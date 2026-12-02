import assert from 'node:assert/strict';
import test from 'node:test';
import { getPersonalLedger } from '../src/ledger/getPersonalLedger.ts';

test('summarizes only the signed-in member’s recorded payments, dues, and payouts', () => {
  const members = [{ member_id: 'mine' }, { member_id: 'other' }];
  const base = { round_members: members, due_date: '2026-12-10', contribution_amount: 1500.25 };
  const paid = { member_id: 'mine', amount: 1500.25, recorded_at: '2026-12-01T10:00:00Z' };
  const payout = { recipient_id: 'mine', amount: 3000.50, recorded_at: '2026-12-02T10:00:00Z' };
  const rounds = [
    { ...base, round_no: 1, payments: [paid, { ...paid, member_id: 'other' }], payouts: [payout] },
    { ...base, round_no: 2, payments: [{ ...paid, amount: 999.76 }], payouts: { ...payout, recipient_id: 'other' } },
    { ...base, round_no: 3, payments: [], payouts: null, contribution_corrections: [paid] },
    { ...base, round_no: 4, round_members: [members[1]], payments: [], payouts: [] },
  ];
  const ledger = getPersonalLedger(rounds, 'mine');

  assert.equal(ledger.contributed, 2500.01);
  assert.equal(ledger.outstanding, 1500.25);
  assert.equal(ledger.received, 3000.50);
  assert.deepEqual(ledger.dueRounds.map(round => round.round_no), [3]);
  assert.deepEqual(ledger.history.map(entry => [entry.kind, entry.roundNo]), [
    ['Payout', 1], ['Contribution', 2], ['Contribution', 1]
  ]);
  assert.deepEqual(getPersonalLedger(rounds, 'outsider'), {
    dueRounds: [], history: [], contributed: 0, outstanding: 0, received: 0
  });
});
