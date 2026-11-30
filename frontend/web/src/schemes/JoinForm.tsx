import { useState, type FormEvent } from 'react';
import { errorMessage } from '@rotating-savings-ledger/core/auth/errorMessage';
import type { MembershipRepository } from '@rotating-savings-ledger/core/schemes/MembershipRepository';

export function JoinForm({ repository, onJoined }: { repository: MembershipRepository; onJoined: () => Promise<void> }) {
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
    <h2>Join a scheme</h2>
    <label>Invitation code<input name="code" maxLength={36} required /></label>
    <label>Your display name<input name="displayName" maxLength={80} required /></label>
    <button disabled={busy}>Join scheme</button>
    <p role="status">{message}</p>
  </form>;
}
