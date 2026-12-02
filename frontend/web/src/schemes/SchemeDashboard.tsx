import type { LedgerRepository } from '@rotating-savings-ledger/core/ledger/LedgerRepository';
import type { MembershipRepository } from '@rotating-savings-ledger/core/schemes/MembershipRepository';
import { MemberPanel } from './MemberPanel';
import { JoinForm } from './JoinForm';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { errorMessage } from '@rotating-savings-ledger/core/auth/errorMessage';
import { formatPKR } from '@rotating-savings-ledger/core/schemes/formatPKR';
import type { SchemeRepository } from '@rotating-savings-ledger/core/schemes/SchemeRepository';

export function SchemeDashboard({ repository, membership, ledger, userId, defaultDisplayName }: { repository: SchemeRepository; membership: MembershipRepository; ledger: LedgerRepository; userId: string; defaultDisplayName: string }) {
  const [selected, setSelected] = useState<string>();
  const [schemes, setSchemes] = useState<Awaited<ReturnType<SchemeRepository['list']>>>();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setSchemes(await repository.list());
    } catch (error) {
      setMessage(errorMessage(error));
    }
  }, [repository]);

  useEffect(() => {
    void refresh();
    const reload = () => void refresh();
    window.addEventListener('focus', reload);
    window.addEventListener('online', reload);
    return () => {
      window.removeEventListener('focus', reload);
      window.removeEventListener('online', reload);
    };
  }, [refresh]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setBusy(true);
    setMessage('');
    try {
      const schemeId = await repository.create({
        name: String(fields.get('name')),
        amount: String(fields.get('amount')),
        displayName: String(fields.get('displayName'))
      });
      form.reset();
      setSelected(schemeId);
      await refresh();
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  const selectedScheme = schemes?.find(scheme => scheme.id === selected) ?? schemes?.[0];

  return <div className="dashboard">
    <aside className="scheme-sidebar" aria-label="Scheme selection">
      <section className="panel scheme-picker">
        <div className="section-heading">
          <h2>Your schemes</h2>
          <button className="text-button" onClick={refresh}>Refresh schemes</button>
        </div>
        {schemes === undefined && !message && <p role="status">Loading schemes…</p>}
        {schemes?.length === 0 && <p>Create your first savings scheme or join one with a code.</p>}
        {schemes && schemes.length > 0 && <ul className="scheme-list">{schemes.map(scheme =>
          <li key={scheme.id}>
            <button className="scheme-option" aria-pressed={selectedScheme?.id === scheme.id} onClick={() => setSelected(scheme.id)}>
              <strong>{scheme.name}</strong>
              <span>{formatPKR(scheme.contribution_amount)} per round</span>
            </button>
          </li>)}</ul>}
      </section>
      <details className="panel action-panel" open={schemes?.length === 0 ? true : undefined}>
        <summary>Create or join a scheme</summary>
        <form onSubmit={submit}>
          <h3>Create a scheme</h3>
          <label>Scheme name<input name="name" maxLength={100} required /></label>
          <label>Your display name<input name="displayName" defaultValue={defaultDisplayName} maxLength={80} required /></label>
          <label>Contribution per round (PKR)<input name="amount" inputMode="decimal" required /></label>
          <button disabled={busy}>Create scheme</button>
        </form>
        <JoinForm repository={membership} onJoined={refresh} defaultDisplayName={defaultDisplayName} />
      </details>
      <p role="status">{message}</p>
    </aside>
    <div className="scheme-content">
      {selectedScheme ? <>
        <div className="scheme-header">
          <h2>{selectedScheme.name}</h2>
          <div className="scheme-amount">
            <span>Contribution per round</span>
            <strong>{formatPKR(selectedScheme.contribution_amount)}</strong>
          </div>
        </div>
        <MemberPanel key={selectedScheme.id} repository={membership} ledger={ledger} schemeId={selectedScheme.id} userId={userId} />
      </> : <section className="panel empty-workspace">
        <h2>Scheme workspace</h2>
        <p>Select a scheme to see its members, contributions, and payouts.</p>
      </section>}
    </div>
  </div>;
}
