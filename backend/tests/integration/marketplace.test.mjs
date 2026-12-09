import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { confirmSignup } from '../supabase/confirmSignup.mjs';

test('confirmed Supabase users use FastAPI with real tenant and branch authorization', { timeout: 240_000 }, async t => {
  const { SAUDAMART_SUPABASE_URL, SAUDAMART_SUPABASE_PUBLISHABLE_KEY, SAUDAMART_MAILPIT_URL,
    SAUDAMART_MARKETPLACE_API_URL } = process.env;
  assert.ok(SAUDAMART_SUPABASE_URL && SAUDAMART_SUPABASE_PUBLISHABLE_KEY && SAUDAMART_MAILPIT_URL && SAUDAMART_MARKETPLACE_API_URL,
    'Set the local Supabase, Mailpit, publishable key and FastAPI test variables.');
  const supabase = new URL(SAUDAMART_SUPABASE_URL);
  const mail = new URL(SAUDAMART_MAILPIT_URL);
  const backend = new URL(SAUDAMART_MARKETPLACE_API_URL);
  for (const url of [supabase, mail, backend]) {
    assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(url.hostname), 'Use a disposable local stack.');
  }

  const tokens = {};
  const emails = {};
  const users = {};
  for (const role of ['owner', 'staff', 'outsider']) {
    const client = createClient(supabase.origin, SAUDAMART_SUPABASE_PUBLISHABLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    t.after(() => client.auth.signOut());
    const email = 'marketplace-' + randomUUID() + '@example.com';
    const password = randomUUID();
    const { data, error } = await client.auth.signUp({ email, password, options: { data: { display_name: role } } });
    assert.ifError(error);
    assert.equal(data.session, null, 'Enable email confirmations.');
    await confirmSignup(mail, supabase, email);
    const signedIn = await client.auth.signInWithPassword({ email, password });
    assert.ifError(signedIn.error);
    tokens[role] = signedIn.data.session.access_token;
    emails[role] = email;
    users[role] = client;
  }

  async function api(actor, method, path, body, status = 200) {
    const response = await fetch(new URL('/v1/marketplace' + path, backend), {
      method,
      headers: { Authorization: 'Bearer ' + tokens[actor], 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
    const expected = Array.isArray(status) ? status : [status];
    assert.ok(expected.includes(response.status), method + ' ' + path + ' returned ' + response.status);
    return response.status !== 204 && response.json();
  }

  const key = randomUUID();
  const payload = { creation_key: key, legal_name: 'Smoke shop', public_name: 'Smoke' };
  const [first, retry] = await Promise.all([
    api('owner', 'POST', '/businesses', payload, 201),
    api('owner', 'POST', '/businesses', payload, 201),
  ]);
  assert.equal(first.id, retry.id);
  const path = '/businesses/' + first.id;
  const location = await api('owner', 'POST', path + '/locations', { label: 'North', dispatch_area: 'Pickup' }, 201);
  assert.deepEqual((await api('outsider', 'GET', '/me')).businesses, []);
  await api('outsider', 'POST', path + '/locations', { label: 'Denied', dispatch_area: 'Pickup' }, 403);

  const invite = await api('owner', 'POST', path + '/invites', { email: emails.staff, role: 'stock_clerk' }, 201);
  await api('outsider', 'POST', '/invites/accept', { code: invite.code }, 403);
  const grant = await api('staff', 'POST', '/invites/accept', { code: invite.code });
  assert.deepEqual((await api('staff', 'GET', '/me')).businesses[0].locations, []);
  const branchPath = path + '/locations/' + location.id;
  const draft = await api('owner', 'POST', branchPath + '/catalog',
    { canonical_code: 'TEA100', merchant_code: 'STOCK-SMOKE' }, 201);
  const stock = branchPath + '/stock/' + draft.id;
  await api('staff', 'GET', stock, undefined, 403);
  await api('outsider', 'GET', stock, undefined, 403);
  const staffPath = path + '/members/' + grant.membership_id;
  await api('owner', 'PUT', staffPath + '/locations/' + location.id, undefined, 204);
  const staff = (await api('staff', 'GET', '/me')).businesses[0];
  assert.deepEqual(staff.roles, ['stock_clerk']);
  assert.deepEqual(staff.locations.map(l => l.id), [location.id]);

  const receipt = { operation_id: randomUUID(), delta_packs: 12, reason: 'Opening count' };
  const duplicates = await Promise.all([
    api('staff', 'POST', stock, receipt),
    api('staff', 'POST', stock, receipt),
  ]);
  assert.deepEqual(duplicates.map(result => result.available_packs), [12, 12]);
  assert.deepEqual(duplicates.map(result => result.movements.length), [1, 1]);
  const dispatch = () => ({ operation_id: randomUUID(), delta_packs: -8, reason: 'Dispatch' });
  const attempts = await Promise.all([
    api('staff', 'POST', stock, dispatch(), [200, 409]),
    api('staff', 'POST', stock, dispatch(), [200, 409]),
  ]);
  assert.equal(attempts.filter(result => result.available_packs === 4).length, 1);
  const savedStock = await api('owner', 'GET', stock);
  assert.equal(savedStock.available_packs, 4);
  assert.deepEqual(savedStock.movements.map(m => m.delta_packs), [-8, 12]);

  const research = path + '/research';
  let workspace = await api('owner', 'GET', research);
  assert.equal(workspace.plan, 'free');
  assert.deepEqual(workspace.sheets, []);
  await api('outsider', 'GET', research, undefined, 403);
  async function ownerRpc(command, fields) {
    const response = await fetch(new URL('/rest/v1/rpc/marketplace_research_' + command, supabase), {
      method: 'POST',
      headers: { apikey: SAUDAMART_SUPABASE_PUBLISHABLE_KEY, Authorization: 'Bearer ' + tokens.owner,
        'Content-Type': 'application/json' },
      body: JSON.stringify({ p_business: first.id, ...fields }),
    });
    assert.ok(response.ok, command + ' RPC returned ' + response.status);
    return response.status === 204 ? null : response.json();
  }
  const dense = JSON.stringify(Array.from({length:384}, (_, i) => Math.round(100000 * Math.sin(i + 1))));
  const different = JSON.stringify(Array.from({length:384}, (_, i) => Math.round(100000 * Math.cos(i + 1))));
  const reservation = await ownerRpc('reserve', { p_kind: 'import' });
  const sheet = await ownerRpc('import', { p_reservation: reservation, p_name: 'Native vector smoke.csv',
    p_offers: [{product_code:'TEA100',product:'Black tea'},{product_code:'RICE1',product:'Rice'}],
    p_embeddings: [dense, different] });
  const run = await ownerRpc('reserve', { p_kind: 'run' });
  const found = await ownerRpc('find', { p_run: run, p_vector: dense, p_code: null });
  assert.deepEqual(found.map(row => row.product_code), ['TEA100']);
  assert.equal(found[0].sheet_id, sheet);
  workspace = await api('owner', 'GET', research);
  assert.equal(workspace.sheets[0].offers, 2);
  assert.equal(workspace.runs_used, 1);
  await api('owner', 'DELETE', research + '/sheets/' + sheet, undefined, 204);
  assert.deepEqual((await api('owner', 'GET', research)).sheets, []);

  const redeem = research + '/subscription/redeem';
  await api('outsider', 'POST', redeem, { code: 'Suleiman' }, 403);
  await api('owner', 'POST', redeem, { code: 'not-the-code' }, 422);
  const redemption = await Promise.all([
    api('owner', 'POST', redeem, { code: 'Suleiman' }, [200, 409]),
    api('owner', 'POST', redeem, { code: 'suleiman' }, [200, 409]),
  ]);
  assert.equal(redemption.filter(value => value.source === 'promotion').length, 1);
  assert.equal(redemption.filter(value => value.detail).length, 1);
  workspace = await api('owner', 'GET', research);
  assert.deepEqual([workspace.plan, workspace.runs_used, workspace.run_limit], ['pro', 1, 200]);
  assert.equal(workspace.subscription.remaining_days, 30);
  assert.ok(Number.isFinite(Date.parse(workspace.subscription.as_of)));
  await api('staff', 'PUT', research + '/subscription/cancel-renewal', undefined, 403);
  const cancelled = await api('owner', 'PUT', research + '/subscription/cancel-renewal');
  assert.equal(cancelled.status, 'active');
  assert.equal(cancelled.renewal, 'cancelled');
  assert.equal(Date.parse(cancelled.ends_at), Date.parse(workspace.subscription.ends_at));
  assert.equal((await api('owner', 'GET', research)).plan, 'pro');

  const independent = await api('outsider', 'POST', '/businesses', {
    creation_key: randomUUID(), legal_name: 'Independent smoke shop', public_name: 'Independent',
  }, 201);
  const profiles = await Promise.all(['owner', 'outsider'].map(actor => api(actor, 'GET', '/me')));
  assert.deepEqual(profiles.map(profile => profile.businesses.map(business => business.id)), [[first.id], [independent.id]]);
  assert.notEqual(profiles[0].user_id, profiles[1].user_id);
  assert.deepEqual(profiles.map(profile => profile.display_name), ['owner', 'outsider']);
  const { error: updateError } = await users.owner.auth.updateUser({ data: { display_name: 'Private owner profile' } });
  assert.ifError(updateError);
  const identities = await Promise.all(['owner', 'outsider'].map(actor => users[actor].auth.getUser()));
  identities.forEach(identity => assert.ifError(identity.error));
  assert.deepEqual(identities.map(identity => identity.data.user.user_metadata.display_name), ['Private owner profile', 'outsider']);
  const inventory = await Promise.all(['owner', 'outsider'].map(async actor => {
    const { data, error } = await users[actor].from('stock_items').insert({
      name: 'Private inventory ' + actor, code: randomUUID(), unit: 'pack', unit_price: 12, quantity: 1, low_stock: 0,
    }).select('id').single();
    assert.ifError(error);
    return data.id;
  }));
  for (const [index, actor] of ['owner', 'outsider'].entries()) {
    const { data, error } = await users[actor].from('stock_items').select('id').in('id', inventory);
    assert.ifError(error);
    assert.deepEqual(data, [{ id: inventory[index] }]);
  }

  const backendDirectory = fileURLToPath(new URL('../../', import.meta.url));
  execFileSync('python', ['tests/integration/supplier_research.py'], {
    cwd: backendDirectory,
    env: { ...process.env, PYTHONPATH: backendDirectory },
    input: JSON.stringify({ supabase: supabase.origin, key: SAUDAMART_SUPABASE_PUBLISHABLE_KEY,
      business: first.id, other_business: independent.id, tokens }),
    stdio: ['pipe', 'inherit', 'inherit'],
    timeout: 180_000,
  });

  await api('owner', 'POST', path + '/verifications', { capability: 'sell' }, 201);
  assert.equal((await api('owner', 'GET', '/me')).businesses[0].capabilities.sell, 'pending');
  await api('staff', 'GET', '/review/verifications', undefined, 403);
  await api('owner', 'DELETE', staffPath, undefined, 204);
  assert.deepEqual((await api('staff', 'GET', '/me')).businesses, []);
  await api('staff', 'GET', stock, undefined, 403);
});
