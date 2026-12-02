import type { getPersonalLedger } from '@rotating-savings-ledger/core/ledger/getPersonalLedger';
import { formatPKR } from '@rotating-savings-ledger/core/schemes/formatPKR';

const date = new Intl.DateTimeFormat('en', { dateStyle: 'medium' });

export function MyLedger({ ledger }: { ledger: ReturnType<typeof getPersonalLedger> }) {
  return <div className="my-ledger">
    <h4>My Ledger</h4>
    <dl className="my-ledger-totals">
      <div><dt>Contributed</dt><dd>{formatPKR(ledger.contributed)}</dd></div>
      <div className={ledger.outstanding > 0 ? 'has-due' : undefined}><dt>Still due</dt><dd>{formatPKR(ledger.outstanding)}</dd></div>
      <div><dt>Payouts received</dt><dd>{formatPKR(ledger.received)}</dd></div>
    </dl>
    <div>
      <h5>Your outstanding contributions</h5>
      {ledger.dueRounds.length === 0 ? <p>You’re up to date.</p> : <ul>
        {ledger.dueRounds.map(round => <li key={round.round_no}>
          Round {round.round_no} · {formatPKR(round.contribution_amount)} · Due {round.due_date}
        </li>)}
      </ul>}
    </div>
    {ledger.history.length > 0 && <details className="my-ledger-history">
      <summary>Payment history</summary>
      <ul>{ledger.history.map(entry => <li key={`${entry.roundNo}-${entry.kind}`}>
        {entry.kind} · Round {entry.roundNo} · {formatPKR(entry.amount)} · {date.format(new Date(entry.recordedAt))}
      </li>)}</ul>
    </details>}
  </div>;
}
