import assert from 'node:assert/strict';
import test from 'node:test';
import { getOutstandingRounds } from '../src/ledger/getOutstandingRounds.ts';

test('lists only the member’s unpaid rounds, earliest due first', () => {
  const member = { member_id: 'mine' };
  const other = { member_id: 'other' };
  const late = { round_no: 1, due_date: '2027-01-10', round_members: [member, other], payments: [other] };
  const early = { ...late, round_no: 2, due_date: '2027-01-02', payouts: [] };
  const paid = { ...early, round_no: 3, payments: [member] };
  const joinedLater = { ...early, round_no: 4, round_members: [other] };
  const closed = { ...early, round_no: 5, payouts: { amount: 500 } };
  assert.deepEqual(getOutstandingRounds([late, early, paid, joinedLater, closed], 'mine'), [early, late]);
  assert.deepEqual(getOutstandingRounds([late, early], 'missing'), []);
});
