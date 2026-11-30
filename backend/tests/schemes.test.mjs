import assert from 'node:assert/strict';
import test from 'node:test';
import { createDatabase } from './createDatabase.mjs';

test('creating a scheme atomically makes its creator an owner and isolates unrelated accounts', async t => {
  const db = await createDatabase();
  t.after(() => db.close());
  const owner = '11111111-1111-1111-1111-111111111111';
  const outsider = '22222222-2222-2222-2222-222222222222';
  await db.query('insert into auth.users values ($1), ($2)', [owner, outsider]);
  await db.exec('set role authenticated');
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [owner]);
  await assert.rejects(db.query("select create_scheme('Travel', 10, '')"), /check constraint/);
  assert.equal((await db.query('select * from schemes')).rows.length, 0);
  await db.query("select create_scheme('Travel', 450.25, 'Ada')");
  assert.deepEqual((await db.query('select display_name, role from scheme_members')).rows, [{ display_name: 'Ada', role: 'owner' }]);
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [outsider]);
  assert.equal((await db.query('select * from schemes')).rows.length, 0);
  assert.equal((await db.query('select * from scheme_members')).rows.length, 0);
});

test('only the owner can invite and each invitation is single-use', async t => {
  const db = await createDatabase();
  t.after(() => db.close());
  const owner = '11111111-1111-1111-1111-111111111111';
  const member = '22222222-2222-2222-2222-222222222222';
  await db.query('insert into auth.users values ($1), ($2)', [owner, member]);
  await db.exec('set role authenticated');
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [owner]);
  const { rows: [{ id }] } = await db.query("select create_scheme('Committee', 100, 'Owner') as id");
  const { rows: [{ code }] } = await db.query('select invite_member($1) as code', [id]);
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [member]);
  await assert.rejects(db.query('select invite_member($1)', [id]), /Only the scheme owner/);
  await assert.rejects(db.query("select join_scheme($1, '')", [code]), /check constraint/);
  await db.query("select join_scheme($1, 'Member')", [code]);
  await assert.rejects(db.query("select join_scheme($1, 'Member')", [code]), /invalid, used or expired/);
  assert.equal((await db.query('select * from schemes')).rows.length, 1);
});

test('owners revoke unused invitations only for the selected scheme', async t => {
  const db = await createDatabase();
  t.after(() => db.close());
  const owner = '11111111-1111-1111-1111-111111111111';
  const member = '22222222-2222-2222-2222-222222222222';
  await db.query('insert into auth.users values ($1), ($2)', [owner, member]);
  await db.exec('set role authenticated');
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [owner]);
  const { rows: [{ first, second }] } = await db.query(
    "select create_scheme('First', 100, 'Owner') as first, create_scheme('Second', 100, 'Owner') as second"
  );
  const { rows: [codes] } = await db.query(
    'select invite_member($1) as used, invite_member($1) as revoked, invite_member($2) as kept',
    [first, second]
  );
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [member]);
  await db.query("select join_scheme($1, 'Member')", [codes.used]);
  await assert.rejects(db.query('select revoke_scheme_invites($1)', [first]), /Only the scheme owner/);
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [owner]);
  await db.query('select revoke_scheme_invites($1)', [first]);
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [member]);
  await assert.rejects(db.query("select join_scheme($1, 'Member')", [codes.revoked]), /invalid, used or expired/);
  await db.query("select join_scheme($1, 'Member')", [codes.kept]);
  assert.equal((await db.query('select count(*)::integer as total from schemes')).rows[0].total, 2);
});
