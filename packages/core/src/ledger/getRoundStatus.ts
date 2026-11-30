type RoundProgress = {
  payments: readonly unknown[];
  round_members: readonly unknown[];
  payouts?: object | readonly object[] | null;
};

export function getRoundStatus(round: RoundProgress) {
  const hasPayout = Array.isArray(round.payouts) ? round.payouts.length > 0 : Boolean(round.payouts);
  if (hasPayout) return 'Paid out';
  if (round.round_members.length > 0 && round.payments.length === round.round_members.length) {
    return 'Ready for payout';
  }
  return 'Collecting contributions';
}
