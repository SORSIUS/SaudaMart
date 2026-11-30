import { useState } from 'react';
import { useLedger } from '@rotating-savings-ledger/core/ledger/useLedger';
import type { LedgerPanelProps } from '@rotating-savings-ledger/core/ledger/LedgerPanelProps';
import { formatPKR } from '@rotating-savings-ledger/core/schemes/formatPKR';

export function LedgerPanel({ repository, schemeId, owner, members }: LedgerPanelProps) {
  const { rounds, message, busy, refresh, save } = useLedger(repository, schemeId);
  const [date, setDate] = useState('');

  return <section>
    <h3>Rounds and payments</h3>
    <button className="secondary" disabled={busy} onClick={refresh}>Refresh ledger</button>
    {owner && <form onSubmit={async event => {
      event.preventDefault();
      if (await save(() => repository.open(schemeId, date))) setDate('');
    }}>
      <label>Due date<input type="date" required value={date} onChange={event => setDate(event.target.value)} /></label>
      <button disabled={busy}>Open round</button>
    </form>}
    {rounds.map(round => {
      const payout = Array.isArray(round.payouts) ? round.payouts[0] : round.payouts;
      const funded = round.payments.length > 0 && round.payments.length === round.round_members.length;
      return <article key={round.round_no}>
        <h4>Round {round.round_no} · {round.due_date}</h4>
        <p>{round.payments.length}/{round.round_members.length} paid · {formatPKR(round.contribution_amount)} each</p>
        {payout && <p>Paid out {formatPKR(payout.amount)} to {members.find(member => member.user_id === payout.recipient_id)?.display_name ?? 'member'}</p>}
        <ul>{round.round_members.map(({ member_id }) => {
          const name = members.find(member => member.user_id === member_id)?.display_name ?? 'Member';
          const paid = round.payments.some(payment => payment.member_id === member_id);
          return <li key={member_id}>
            {name} · {paid ? 'Paid' : 'Due'}{' '}
            {owner && !paid && <button disabled={busy} onClick={() => save(() => repository.pay(schemeId, round.round_no, member_id))}>Record contribution</button>}
            {owner && funded && !payout && <button disabled={busy} onClick={() => {
              if (window.confirm(`Record the payout to ${name}?`)) void save(() => repository.payout(schemeId, round.round_no, member_id));
            }}>Record payout to {name}</button>}
          </li>;
        })}</ul>
      </article>;
    })}
    <p role="status">{message}</p>
  </section>;
}
