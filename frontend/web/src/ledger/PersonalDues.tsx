import { formatPKR } from '@rotating-savings-ledger/core/schemes/formatPKR';

export function PersonalDues({ rounds }: {
  rounds: readonly { round_no: number; due_date: string; contribution_amount: number }[];
}) {
  return <div className="personal-dues">
    <h4>Your outstanding contributions</h4>
    {rounds.length === 0 ? <p>You’re up to date.</p> : <ul>
      {rounds.map(round => <li key={round.round_no}>
        Round {round.round_no} · {formatPKR(round.contribution_amount)} · Due {round.due_date}
      </li>)}
    </ul>}
  </div>;
}
