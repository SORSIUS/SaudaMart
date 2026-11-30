import assert from 'node:assert/strict';
import test from 'node:test';
import { getRoundStatus } from '../src/ledger/getRoundStatus.ts';

test('round status handles incomplete, fully funded and paid rounds', () => {
  const empty = { payments: [], round_members: [], payouts: [] };
  assert.equal(getRoundStatus(empty), 'Collecting contributions');
  const open = { ...empty, round_members: [{}, {}], payments: [{}] };
  assert.equal(getRoundStatus(open), 'Collecting contributions');
  assert.equal(getRoundStatus({ ...open, payments: [{}, {}] }), 'Ready for payout');
  assert.equal(getRoundStatus({ ...open, payouts: { amount: 200 } }), 'Paid out');
  assert.equal(getRoundStatus({ ...open, payouts: [{ amount: 200 }] }), 'Paid out');
});
