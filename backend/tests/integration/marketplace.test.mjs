import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { createClient } from '@supabase/supabase-js';
import { confirmSignup } from '../supabase/confirmSignup.mjs';

test('confirmed Supabase users use FastAPI with real tenant and branch authorization', { timeout: 90_000 }, async t => {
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
  }

  async function api(actor, method, path, body, status = 200) {
    const response = await fetch(new URL('/v1/marketplace' + path, backend), {
      method,
      headers: { Authorization: 'Bearer ' + tokens[actor], 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
    assert.equal(response.status, status, method + ' ' + path);
    return status !== 204 && response.json();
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
  const staffPath = path + '/members/' + grant.membership_id;
  await api('owner', 'PUT', staffPath + '/locations/' + location.id, undefined, 204);
  const staff = (await api('staff', 'GET', '/me')).businesses[0];
  assert.deepEqual(staff.roles, ['stock_clerk']);
  assert.deepEqual(staff.locations.map(l => l.id), [location.id]);

  await api('owner', 'POST', path + '/verifications', { capability: 'sell' }, 201);
  assert.equal((await api('owner', 'GET', '/me')).businesses[0].capabilities.sell, 'pending');
  await api('staff', 'GET', '/review/verifications', undefined, 403);
  await api('owner', 'DELETE', staffPath, undefined, 204);
  assert.deepEqual((await api('staff', 'GET', '/me')).businesses, []);
});
