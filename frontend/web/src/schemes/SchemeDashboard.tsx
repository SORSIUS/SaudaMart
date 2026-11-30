import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { errorMessage } from '@hisaab/core/auth/errorMessage';
import { formatPKR } from '@hisaab/core/schemes/formatPKR';
import type { SchemeRepository } from '@hisaab/core/schemes/SchemeRepository';

export function SchemeDashboard({ repository }: { repository: SchemeRepository }) {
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
      await repository.create({
        name: String(fields.get('name')),
        amount: String(fields.get('amount')),
        displayName: String(fields.get('displayName'))
      });
      form.reset();
      await refresh();
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return <div className="dashboard">
    <section>
      <h2>Your schemes</h2>
      {schemes?.length === 0 && <p>Create your first savings scheme.</p>}
      {schemes && schemes.length > 0 && <ul>{schemes.map(scheme =>
        <li key={scheme.id}>{scheme.name} · {formatPKR(scheme.contribution_amount)} per round</li>)}</ul>}
      <button className="secondary" onClick={refresh}>Refresh schemes</button>
    </section>
    <form onSubmit={submit}>
      <h2>Create a scheme</h2>
      <label>Scheme name<input name="name" maxLength={100} required /></label>
      <label>Your display name<input name="displayName" maxLength={80} required /></label>
      <label>Contribution per round (PKR)<input name="amount" inputMode="decimal" required /></label>
      <button disabled={busy}>Create scheme</button>
    </form>
    <p role="status">{message}</p>
  </div>;
}
