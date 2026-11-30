type ContributionRound = {
  round_no: number;
  due_date: string;
  round_members: readonly { member_id: string }[];
  payments: readonly { member_id: string }[];
  payouts?: object | readonly object[] | null;
};

export function getOutstandingRounds<T extends ContributionRound>(rounds: readonly T[], memberId: string): T[] {
  return rounds.filter(round =>
    (Array.isArray(round.payouts) ? round.payouts.length === 0 : !round.payouts) &&
    round.round_members.some(member => member.member_id === memberId) &&
    !round.payments.some(payment => payment.member_id === memberId)
  ).sort((a, b) => a.due_date.localeCompare(b.due_date) || a.round_no - b.round_no);
}
