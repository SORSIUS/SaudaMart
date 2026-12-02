import { getOutstandingRounds } from './getOutstandingRounds.ts';

type RecordedAmount = { amount: number; recorded_at: string };
type Payout = RecordedAmount & { recipient_id: string };
type PersonalRound = {
  round_no: number;
  due_date: string;
  contribution_amount: number;
  round_members: readonly { member_id: string }[];
  payments: readonly (RecordedAmount & { member_id: string })[];
  payouts: Payout | Payout[] | null;
};

type PersonalEntry = {
  kind: 'Contribution' | 'Payout';
  roundNo: number;
  amount: number;
  recordedAt: string;
};

export function getPersonalLedger(rounds: readonly PersonalRound[], userId: string) {
  const dueRounds = getOutstandingRounds(rounds, userId);
  const history: PersonalEntry[] = [];
  let contributed = 0;
  let received = 0;

  for (const round of rounds) {
    const payment = round.payments.find(entry => entry.member_id === userId);
    if (payment) {
      contributed += Math.round(payment.amount * 100);
      history.push({ kind: 'Contribution', roundNo: round.round_no, amount: payment.amount, recordedAt: payment.recorded_at });
    }

    const payout = Array.isArray(round.payouts) ? round.payouts[0] : round.payouts;
    if (payout?.recipient_id === userId) {
      received += Math.round(payout.amount * 100);
      history.push({ kind: 'Payout', roundNo: round.round_no, amount: payout.amount, recordedAt: payout.recorded_at });
    }
  }

  history.sort((a, b) => Date.parse(b.recordedAt) - Date.parse(a.recordedAt) || b.roundNo - a.roundNo);
  const due = dueRounds.reduce((total, round) => total + Math.round(round.contribution_amount * 100), 0);
  return { dueRounds, history, contributed: contributed / 100, outstanding: due / 100, received: received / 100 };
}
