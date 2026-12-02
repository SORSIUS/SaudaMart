import { useState, type FormEvent } from 'react';
import { errorMessage } from '@rotating-savings-ledger/core/auth/errorMessage';
import type { MembershipRepository } from '@rotating-savings-ledger/core/schemes/MembershipRepository';

export function JoinForm({ repository, onJoined, defaultDisplayName }: { repository: MembershipRepository; onJoined: () => Promise<void>; defaultDisplayName: string }) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function join(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setBusy(true);
    setMessage('');
    try {
      await repository.join(String(fields.get('code')), String(fields.get('displayName')));
      form.reset();
      await onJoined();
      setMessage('You joined the scheme.');
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return <form onSubmit={join}>
    <h3>Join a scheme</h3>
    <label>Invitation code<input name="code" maxLength={36} required /></label>
    <label>Your display name<input name="displayName" defaultValue={defaultDisplayName} maxLength={80} required /></label>
    <button disabled={busy}>Join scheme</button>
    <p role="status">{message}</p>
  </form>;
}
