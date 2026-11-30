import assert from 'node:assert/strict';
import test from 'node:test';
import { createDatabase } from './createDatabase.mjs';

test('round snapshots, owner-only writes, retries and fully funded payouts', async t => {
  const db = await createDatabase();
  t.after(() => db.close());
  const owner = '11111111-1111-1111-1111-111111111111';
  const member = '22222222-2222-2222-2222-222222222222';
  await db.query('insert into auth.users values ($1), ($2)', [owner, member]);
  await db.exec('set role authenticated');
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [owner]);
  const { rows: [{ id }] } = await db.query("select create_scheme('Committee', 100.15, 'Owner') as id");
  await db.query("select open_round($1, '2026-12-15')", [id]);
  const { rows: [{ code }] } = await db.query('select invite_member($1) as code', [id]);
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [member]);
  await db.query("select join_scheme($1, 'Member')", [code]);
  await assert.rejects(db.query('select record_payment($1, 1, $2)', [id, owner]), /Only the scheme owner/);
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [owner]);
  await assert.rejects(db.query('select record_payment($1, 1, $2)', [id, member]), /foreign key constraint/);
  await assert.rejects(db.query('select record_payout($1, 1, $2)', [id, owner]), /Record every contribution/);
  await db.query('select record_payment($1, 1, $2)', [id, owner]);
  await db.query('select record_payment($1, 1, $2)', [id, owner]);
  await db.query('select record_payout($1, 1, $2)', [id, owner]);
  await db.query('select record_payout($1, 1, $2)', [id, owner]);
  assert.equal((await db.query('select amount from payouts')).rows[0].amount, '100.15');
  assert.equal((await db.query('select amount from payments')).rows.length, 1);
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [member]);
  for (const table of ['payments', 'payouts']) {
    const { rows } = await db.query(`select recorded_by, recorded_at from ${table}`);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].recorded_by, owner);
    assert.ok(rows[0].recorded_at instanceof Date);
  }
});

test('agent summary respects caller visibility and omits personal identifiers', async t => {
  const db = await createDatabase();
  t.after(() => db.close());
  const owner = '11111111-1111-1111-1111-111111111111';
  const outsider = '22222222-2222-2222-2222-222222222222';
  await db.query('insert into auth.users values ($1), ($2)', [owner, outsider]);
  await db.exec('set role authenticated');
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [owner]);
  const { rows: [{ id }] } = await db.query("select create_scheme('Private title', 250, 'Private name') as id");
  await db.query("select open_round($1, '2026-12-15')", [id]);
  const { rows: [{ summary }] } = await db.query('select agent_ledger_summary($1) as summary', [id]);
  assert.deepEqual(summary, { currency: 'PKR', rounds: [{
    round_no: 1, due_date: '2026-12-15', contribution_amount: 250, participants: 1, paid: 0, payout_amount: null
  }] });
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [outsider]);
  assert.equal((await db.query('select agent_ledger_summary($1) as summary', [id])).rows[0].summary, null);
});

test('correcting a contribution preserves history and cannot undo a replacement or a payout', async t => {
  const db = await createDatabase();
  t.after(() => db.close());
  const owner = '11111111-1111-1111-1111-111111111111';
  const outsider = '22222222-2222-2222-2222-222222222222';
  await db.query('insert into auth.users values ($1), ($2)', [owner, outsider]);
  await db.exec('set role authenticated');
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [owner]);
  const { rows: [{ id }] } = await db.query("select create_scheme('Committee', 100.15, 'Owner') as id");
  await db.query("select open_round($1, '2026-12-15')", [id]);
  await db.query('select record_payment($1, 1, $2)', [id, owner]);
  const { rows: [{ entry_id: original }] } = await db.query('select entry_id from payments');
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [outsider]);
  await assert.rejects(db.query('select correct_contribution($1, 1, $2, $3)', [id, owner, original]), /Only the scheme owner/);
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [owner]);
  await db.query('select correct_contribution($1, 1, $2, $3)', [id, owner, original]);
  assert.equal((await db.query('select * from payments')).rows.length, 0);
  assert.deepEqual((await db.query('select id, amount, corrected_by from contribution_corrections')).rows,
    [{ id: original, amount: '100.15', corrected_by: owner }]);
  await assert.rejects(db.query('select record_payout($1, 1, $2)', [id, owner]), /Record every contribution/);
  await db.query('select record_payment($1, 1, $2)', [id, owner]);
  await db.query('select correct_contribution($1, 1, $2, $3)', [id, owner, original]);
  const { rows: [{ entry_id: replacement }] } = await db.query('select entry_id from payments');
  assert.notEqual(replacement, original);
  await db.query('select record_payout($1, 1, $2)', [id, owner]);
  await assert.rejects(db.query('select correct_contribution($1, 1, $2, $3)', [id, owner, replacement]), /after payout/);
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [outsider]);
  assert.equal((await db.query('select * from contribution_corrections')).rows.length, 0);
});
