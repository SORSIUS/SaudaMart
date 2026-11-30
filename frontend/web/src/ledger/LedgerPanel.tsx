import { getOutstandingRounds } from '@rotating-savings-ledger/core/ledger/getOutstandingRounds';
import { PersonalDues } from './PersonalDues';
import { formatEntryAttribution } from '@rotating-savings-ledger/core/ledger/formatEntryAttribution';
import { useRefreshOnResume } from '../lifecycle/useRefreshOnResume';
import { getRoundStatus } from '@rotating-savings-ledger/core/ledger/getRoundStatus';
import { useState } from 'react';
import { useLedger } from '@rotating-savings-ledger/core/ledger/useLedger';
import type { LedgerPanelProps } from '@rotating-savings-ledger/core/ledger/LedgerPanelProps';
import { formatPKR } from '@rotating-savings-ledger/core/schemes/formatPKR';

export function LedgerPanel({ repository, schemeId, userId, owner, members }: LedgerPanelProps) {
  const { rounds, loaded, message, busy, refresh, save } = useLedger(repository, schemeId);
  useRefreshOnResume(refresh);
  const [date, setDate] = useState('');
  const [showPaid, setShowPaid] = useState(true);
  const visibleRounds = showPaid ? rounds : rounds.filter(round => getRoundStatus(round) !== 'Paid out');

  return <section className="panel ledger-panel" id="ledger-rounds">
    <div className="section-heading"><h3>Rounds and payments</h3>
    <button className="secondary" disabled={busy} onClick={refresh}>Refresh ledger</button></div>
    {loaded && <PersonalDues rounds={getOutstandingRounds(rounds, userId)} />}
    {owner && <form onSubmit={async event => {
      event.preventDefault();
      if (await save(() => repository.open(schemeId, date))) setDate('');
    }}>
      <label>Due date<input type="date" required value={date} onChange={event => setDate(event.target.value)} /></label>
      <button disabled={busy}>Open round</button>
    </form>}
    {rounds.length > 0 && <label className="ledger-filter">
      <input type="checkbox" checked={showPaid} onChange={event => setShowPaid(event.target.checked)} />
      Show paid-out rounds
    </label>}
    {loaded && rounds.length === 0 && <p className="empty-ledger">No rounds yet. {owner ? 'Open the first round when the members are ready.' : 'Rounds appear here when the owner opens them.'}</p>}
    {rounds.length > 0 && visibleRounds.length === 0 && <p>All rounds have paid out.</p>}
    {visibleRounds.map(round => {
      const payout = Array.isArray(round.payouts) ? round.payouts[0] : round.payouts;
      const status = getRoundStatus(round);
      return <article className="round-card" key={round.round_no}>
        <div className="section-heading"><h4>Round {round.round_no} <span className="round-date">· {round.due_date}</span></h4><span className="round-status" data-status={status}>{status}</span></div>
        <p className="round-meta">{round.payments.length}/{round.round_members.length} paid · {formatPKR(round.contribution_amount)} each</p>
        <progress className="round-progress" aria-label={`Contributions recorded for round ${round.round_no}`} value={round.payments.length} max={Math.max(1, round.round_members.length)} />
        {payout && <p>Paid out {formatPKR(payout.amount)} to {members.find(member => member.user_id === payout.recipient_id)?.display_name ?? 'member'}</p>}
        {payout && <p>{formatEntryAttribution(payout, members)}</p>}
        <ul className="ledger-entries">{round.round_members.map(({ member_id }) => {
          const name = members.find(member => member.user_id === member_id)?.display_name ?? 'Member';
          const payment = round.payments.find(payment => payment.member_id === member_id);
          return <li key={member_id}>
            {name} · {payment ? 'Paid' : 'Due'}{' '}
            {payment && <p>{formatEntryAttribution(payment, members)}</p>}
            {owner && payment && !payout && <button className="secondary" disabled={busy} onClick={() => {
              if (window.confirm(`Undo the recorded contribution for ${name}?`)) {
                void save(() => repository.correctContribution(schemeId, round.round_no, member_id, payment.entry_id));
              }
            }}>Undo contribution</button>}
            {owner && !payment && <button disabled={busy} onClick={() => save(() => repository.pay(schemeId, round.round_no, member_id))}>Record contribution</button>}
            {owner && status === 'Ready for payout' && <button disabled={busy} onClick={() => {
              if (window.confirm(`Record the payout to ${name}?`)) void save(() => repository.payout(schemeId, round.round_no, member_id));
            }}>Record payout to {name}</button>}
          </li>;
        })}</ul>
        {round.contribution_corrections.map(correction => <p key={correction.id}>
          Undid {formatPKR(correction.amount)} for {members.find(member => member.user_id === correction.member_id)?.display_name ?? 'member'} · {formatEntryAttribution({
            recorded_by: correction.corrected_by, recorded_at: correction.corrected_at
          }, members, 'Corrected')}
        </p>)}
      </article>;
    })}
    <p role="status">{message}</p>
  </section>;
}
