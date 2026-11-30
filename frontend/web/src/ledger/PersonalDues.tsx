import { formatPKR } from '@rotating-savings-ledger/core/schemes/formatPKR';

export function PersonalDues({ rounds }: {
  rounds: readonly { round_no: number; due_date: string; contribution_amount: number }[];
}) {
  const outstanding = rounds.reduce((sum, round) => sum + Math.round(round.contribution_amount * 100), 0);
  return <div className="personal-dues">
    <h4>Your outstanding contributions</h4>
    <strong className="dues-total">{formatPKR(outstanding / 100)}</strong>
    {rounds.length === 0 ? <p>You’re up to date.</p> : <ul>
      {rounds.map(round => <li key={round.round_no}>
        Round {round.round_no} · {formatPKR(round.contribution_amount)} · Due {round.due_date}
      </li>)}
    </ul>}
  </div>;
}
