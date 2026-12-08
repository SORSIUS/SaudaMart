import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { createDatabase } from './createDatabase.mjs';

const owner = '20000000-0000-0000-0000-000000000001';
const staff = '20000000-0000-0000-0000-000000000002';
const outsider = '20000000-0000-0000-0000-000000000003';
const reviewer = '20000000-0000-0000-0000-000000000004';
const unverified = '20000000-0000-0000-0000-000000000005';

async function setup(t) {
  const db = await createDatabase();
  t.after(() => db.close());
  for (const [user, name, verified] of [
    [owner, 'Owner', true],
    [staff, 'Staff', true],
    [outsider, 'Outsider', true],
    [reviewer, 'Reviewer', true],
    [unverified, 'Unverified', false],
  ]) {
    await db.query(
      'insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values ($1,$2,$3,$4)',
      [user, name.toLowerCase() + '@example.test', verified ? new Date().toISOString() : null,
        JSON.stringify({ display_name: name, role: 'owner' })],
    );
  }
  return db;
}

async function as(db, user) {
  await db.exec('set role authenticated');
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [user]);
}

async function call(db, name, ...params) {
  const placeholders = params.map((_, i) => '$' + (i + 1)).join(',');
  const { rows } = await db.query('select public.marketplace_' + name + '(' + placeholders + ') as result', params);
  return rows[0].result;
}

test('marketplace profiles require verified email and create an isolated owner workspace', async t => {
  const db = await setup(t);
  await as(db, unverified);
  await assert.rejects(call(db, 'me'), /verified account/);
  await as(db, owner);
  const key = randomUUID();
  const business = await call(db, 'create_business', key, 'Shop Legal', 'Shop');
  assert.equal(await call(db, 'create_business', key, 'Shop Legal', 'Shop'), business);
  await assert.rejects(call(db, 'create_business', key, 'Changed', 'Shop'), /already used/);
  const me = await call(db, 'me');
  assert.equal(me.display_name, 'Owner');
  assert.deepEqual(me.businesses.map(b => [b.id, b.roles]), [[business, ['owner']]]);

  await as(db, outsider);
  assert.deepEqual((await call(db, 'me')).businesses, []);
  assert.deepEqual((await db.query('select id from marketplace.businesses')).rows, []);
  assert.deepEqual((await db.query('select user_id from marketplace.profiles')).rows, [{ user_id: outsider }]);
  await assert.rejects(call(db, 'create_location', business, 'Warehouse', 'Zone'), /unavailable/);
  await assert.rejects(db.query("insert into marketplace.memberships(business_id,user_id) values ($1,$2)", [business, outsider]), /permission denied/);
  await db.exec('set role anon');
  await assert.rejects(call(db, 'me'), /permission denied/);
});

test('marketplace checks current Auth restrictions before granting access to a signed-in account', async t => {
  const db = await setup(t);
  await as(db, owner);
  const business = await call(db, 'create_business', randomUUID(), 'Account state', 'Account state');
  await call(db, 'create_location', business, 'Branch', 'Area');
  await db.exec('reset role');
  await db.query("update auth.users set banned_until = now() + interval '1 hour' where id = $1", [owner]);
  await as(db, owner);
  assert.deepEqual((await db.query('select id from marketplace.businesses')).rows, []);
  assert.deepEqual((await db.query('select user_id from marketplace.profiles')).rows, []);
  await assert.rejects(call(db, 'me'), /verified account/);
  await assert.rejects(call(db, 'create_location', business, 'Second', 'Area'), /unavailable/);
  await db.exec('reset role');
  await db.query("update auth.users set banned_until = now() - interval '1 hour' where id = $1", [owner]);
  await as(db, owner);
  assert.equal((await call(db, 'me')).businesses[0].id, business);
  await db.exec('reset role');
  await db.query("update auth.users set deleted_at = now() where id = $1", [owner]);
  await as(db, owner);
  await assert.rejects(call(db, 'me'), /verified account/);
});

test('staff invitations are email-bound, single-use and scoped to owner-granted branches', async t => {
  const db = await setup(t);
  await as(db, owner);
  const business = await call(db, 'create_business', randomUUID(), 'Shop Legal', 'Shop');
  const branch = await call(db, 'create_location', business, 'North', 'Pickup');
  assert.equal(await call(db, 'create_location', business, 'north', 'Pickup'), branch);
  const otherBranch = await call(db, 'create_location', business, 'South', 'Pickup');
  assert.deepEqual((await call(db, 'me')).businesses[0].locations.map(l => l.id), [branch, otherBranch]);
  await assert.rejects(call(db, 'invite_staff', business, 'staff@example.test', 'owner'), /invalid/);
  const invite = await call(db, 'invite_staff', business, 'Staff@example.test', 'stock_clerk');
  const team = await call(db, 'team', business);
  assert.deepEqual(team.members.map(m => m.display_name), ['Owner']);
  assert.deepEqual(team.invites.map(i => Object.keys(i).sort()), [['email', 'expires_at', 'id', 'role']]);
  assert.equal((await call(db, 'me')).can_review, false);
  const pending = await call(db, 'invite_staff', business, 'staff@example.test', 'approver');

  await as(db, outsider);
  await assert.rejects(call(db, 'accept_invite', invite.code), /unavailable/);
  const otherBusiness = await call(db, 'create_business', randomUUID(), 'Other Legal', 'Other');
  const otherLocation = await call(db, 'create_location', otherBusiness, 'Other', 'Pickup');

  await as(db, staff);
  await assert.rejects(call(db, 'team', business), /unavailable/);
  const member = await call(db, 'accept_invite', invite.code);
  assert.equal(await call(db, 'accept_invite', invite.code), member);
  await assert.rejects(call(db, 'accept_invite', pending.code), /active membership/);
  assert.deepEqual((await call(db, 'me')).businesses[0].roles, ['stock_clerk']);
  assert.deepEqual((await db.query('select id from marketplace.business_locations')).rows, []);
  await assert.rejects(call(db, 'grant_location', business, member, branch), /unavailable/);

  await as(db, owner);
  await assert.rejects(call(db, 'grant_location', business, member, otherLocation), /unavailable/);
  await call(db, 'grant_location', business, member, branch);
  await call(db, 'grant_location', business, member, branch);

  await as(db, staff);
  assert.deepEqual((await call(db, 'me')).businesses[0].locations.map(l => l.id), [branch]);
  assert.deepEqual((await db.query('select id from marketplace.business_locations')).rows, [{ id: branch }]);
  await assert.rejects(db.query('select token_digest from marketplace.business_invites'), /permission denied/);

  await as(db, owner);
  const roster = await call(db, 'team', business);
  assert.deepEqual(roster.members.find(m => m.id === member).location_ids, [branch]);
  await call(db, 'revoke_member', business, member);
  await as(db, staff);
  assert.deepEqual((await call(db, 'me')).businesses, []);
  await assert.rejects(call(db, 'accept_invite', pending.code), /unavailable/);
  await assert.rejects(call(db, 'accept_invite', invite.code), /unavailable/);

  await as(db, owner);
  const revoked = await call(db, 'invite_staff', business, 'staff@example.test', 'purchaser');
  await call(db, 'revoke_invite', business, revoked.id);
  const fresh = await call(db, 'invite_staff', business, 'staff@example.test', 'purchaser');
  await as(db, staff);
  await assert.rejects(call(db, 'accept_invite', revoked.code), /unavailable/);
  await call(db, 'accept_invite', fresh.code);
  assert.deepEqual((await call(db, 'me')).businesses[0].roles, ['purchaser']);
  assert.deepEqual((await call(db, 'me')).businesses[0].locations, []);
  await db.exec('reset role');
  assert.equal((await db.query("select count(*)::integer as n from marketplace.audit_events where action = 'location.granted'")).rows[0].n, 1);
});

test('catalog drafts identify the exact product and stay within a branch and role', async t => {
  const db = await setup(t);
  await db.query("insert into marketplace.products(canonical_code,name,pack_amount) values ('TEA100','Loose leaf tea','100 g')");
  await as(db, owner);
  const business = await call(db, 'create_business', randomUUID(), 'Catalog Legal', 'Catalog');
  const branch = await call(db, 'create_location', business, 'North', 'Pickup');
  const other = await call(db, 'create_location', business, 'South', 'Pickup');
  const invite = await call(db, 'invite_staff', business, 'staff@example.test', 'catalog_manager');
  await assert.rejects(call(db, 'create_catalog_draft', business, branch, 'UNKNOWN', 'LOCAL'), /unavailable/);
  const id = await call(db, 'create_catalog_draft', business, branch, 'TEA100', 'LOCAL');
  assert.equal(await call(db, 'create_catalog_draft', business, branch, 'TEA100', 'LOCAL'), id);
  await assert.rejects(call(db, 'create_catalog_draft', business, branch, 'TEA100', 'DIFFERENT'), /different merchant/);
  await as(db, staff);
  const member = await call(db, 'accept_invite', invite.code);
  await assert.rejects(call(db, 'catalog_drafts', business, branch), /location is unavailable/);
  await as(db, owner);
  await call(db, 'grant_location', business, member, branch);
  await as(db, staff);
  assert.equal(await call(db, 'offer_terms', business, branch, id), null);
  const first = await call(db, 'save_offer_terms', business, branch, id, 0, 10, 260000, 1, 10, 1);
  assert.equal(first.version_no, 1);
  assert.deepEqual(await call(db, 'save_offer_terms', business, branch, id, 0, 10, 260000, 1, 10, 1), first);
  await assert.rejects(call(db, 'save_offer_terms', business, branch, id, 0, 10, 270000, 1, 10, 1), /have changed/);
  const second = await call(db, 'save_offer_terms', business, branch, id, 1, 10, 270000, 1, 10, 1);
  assert.equal(second.version_no, 2);
  await assert.rejects(call(db, 'offer_terms', business, other, id), /unavailable/);
  assert.deepEqual(await call(db, 'catalog_drafts', business, branch), [
    {id, canonical_code: 'TEA100', merchant_code: 'LOCAL', name: 'Loose leaf tea', pack_amount: '100 g'},
  ]);
  await assert.rejects(call(db, 'catalog_drafts', business, other), /location is unavailable/);
  await assert.rejects(db.query('select id from marketplace.listings'), /permission denied/);
});

test('branch stock records atomic adjustments and enforces branch and role boundaries', async t => {
  const db = await setup(t);
  await db.query("insert into marketplace.products(canonical_code,name,pack_amount) values ('STOCK-TEA','Tea','100 g')");
  await as(db, owner);
  const business = await call(db, 'create_business', randomUUID(), 'Stock Shop', 'Stock');
  const branch = await call(db, 'create_location', business, 'North', 'Pickup');
  const other = await call(db, 'create_location', business, 'South', 'Pickup');
  const item = await call(db, 'create_catalog_draft', business, branch, 'STOCK-TEA', 'LOCAL');
  await call(db, 'save_offer_terms', business, branch, item, 0, 10, 260000, 1, 10, 1);
  assert.equal((await call(db, 'stock_estimate_context', business, branch, item)).available_packs, null);
  const clerkInvite = await call(db, 'invite_staff', business, 'staff@example.test', 'stock_clerk');
  const catalogInvite = await call(db, 'invite_staff', business, 'outsider@example.test', 'catalog_manager');
  await assert.rejects(call(db, 'stock_history', business, other, item), /unavailable/);
  await as(db, staff);
  const clerk = await call(db, 'accept_invite', clerkInvite.code);
  await assert.rejects(call(db, 'branch_stock', business, branch), /unavailable/);
  await as(db, outsider);
  const catalog = await call(db, 'accept_invite', catalogInvite.code);
  await as(db, owner);
  await call(db, 'grant_location', business, clerk, branch);
  await call(db, 'grant_location', business, catalog, branch);
  await as(db, staff);
  const operation = randomUUID();
  const initial = await call(db, 'adjust_branch_stock', business, branch, item, operation, 115, 'Received delivery');
  assert.equal(initial.available_packs, 115);
  assert.equal(initial.movements.length, 1);
  assert.deepEqual(await call(db, 'adjust_branch_stock', business, branch, item, operation, 115, 'Received delivery'), initial);
  await assert.rejects(call(db, 'adjust_branch_stock', business, branch, item, operation, 150, 'Received delivery'), /already used/);
  await assert.rejects(call(db, 'adjust_branch_stock', business, branch, item, randomUUID(), -116, 'Damaged'), /exceeds/);
  const updated = await call(db, 'adjust_branch_stock', business, branch, item, randomUUID(), -5, 'Damaged');
  assert.equal(updated.available_packs, 110);
  assert.deepEqual(updated.movements.map(m => m.balance_after), [110, 115]);
  await as(db, outsider);
  assert.equal((await call(db, 'branch_stock', business, branch))[0].available_packs, 110);
  assert.equal((await call(db, 'stock_estimate_context', business, branch, item)).terms.version_no, 1);
  await assert.rejects(call(db, 'adjust_branch_stock', business, branch, item, randomUUID(), 1, 'Denied'), /unavailable/);
  await assert.rejects(db.query('select listing_id from marketplace.stock_balances'), /permission denied/);
});

test('only an assigned reviewer can decide a capability and the reason stays private', async t => {
  const db = await setup(t);
  await as(db, owner);
  const business = await call(db, 'create_business', randomUUID(), 'Shop Legal', 'Shop');
  const sale = await call(db, 'submit_verification', business, 'sell');
  const buy = await call(db, 'submit_verification', business, 'buy_trade');
  assert.equal(await call(db, 'submit_verification', business, 'sell'), sale);
  await assert.rejects(call(db, 'decide_verification', sale, 'approved', 'Owner'), /Reviewer access/);
  await as(db, reviewer);
  await call(db, 'me');
  await assert.rejects(call(db, 'assigned_verifications'), /Reviewer access/);
  await db.exec('reset role');
  await db.query("insert into marketplace.platform_roles(user_id, role) values ($1, 'reviewer')", [reviewer]);
  await as(db, reviewer);
  assert.deepEqual(await call(db, 'assigned_verifications'), []);
  await assert.rejects(call(db, 'decide_verification', sale, 'approved', 'Unassigned'), /unavailable/);
  await db.exec('reset role');
  await db.query('update marketplace.verification_cases set assigned_to = $1 where id in ($2,$3)', [reviewer, sale, buy]);
  await as(db, reviewer);
  assert.equal((await call(db, 'assigned_verifications')).length, 2);
  await call(db, 'decide_verification', sale, 'approved', 'Seller evidence verified');
  await call(db, 'decide_verification', sale, 'approved', 'Seller evidence verified');
  await assert.rejects(call(db, 'decide_verification', sale, 'rejected', 'Different'), /already decided/);
  await call(db, 'decide_verification', buy, 'rejected', 'Needs new evidence');
  await as(db, owner);
  assert.deepEqual((await call(db, 'me')).businesses[0].capabilities, { sell: 'approved', buy_trade: 'rejected' });
  await assert.rejects(db.query('select private_reason from marketplace.verification_cases'), /permission denied/);
  await assert.rejects(call(db, 'submit_verification', business, 'sell'), /already approved/);
  assert.notEqual(await call(db, 'submit_verification', business, 'buy_trade'), buy);
  assert.equal((await call(db, 'me')).businesses[0].capabilities.buy_trade, 'pending');
});
