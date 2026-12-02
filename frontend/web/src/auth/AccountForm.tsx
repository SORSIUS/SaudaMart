import { useState, type FormEvent } from 'react';
import { AccountService } from '@rotating-savings-ledger/core/auth/AccountService';
import { errorMessage } from '@rotating-savings-ledger/core/auth/errorMessage';

export function AccountForm({ account }: { account: AccountService }) {
  const [mode, setMode] = useState<'signIn' | 'signUp'>('signIn');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setMessage('');
    try {
      const email = String(fields.get('email'));
      const password = String(fields.get('password'));
      const session = mode === 'signUp'
        ? await account.signUp({
          email, password, displayName: String(fields.get('displayName')), confirmPassword: String(fields.get('confirmPassword'))
        })
        : await account.signIn(email, password);
      if (!session && mode === 'signUp') setMessage('Check your email to verify your account, then sign in.');
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return <form onSubmit={submit}>
    <h2>{mode === 'signIn' ? 'Sign in' : 'Create an account'}</h2>
    {mode === 'signUp' && <label>Display name<input name="displayName" autoComplete="nickname" maxLength={80} required /></label>}
    <label>Email<input name="email" type="email" autoComplete="email" required /></label>
    <label>Password<input name="password" type="password" autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'} required /></label>
    {mode === 'signUp' && <label>Confirm password<input name="confirmPassword" type="password" autoComplete="new-password" required /></label>}
    <button disabled={busy}>{mode === 'signIn' ? 'Sign in' : 'Create account'}</button>
    <button type="button" className="secondary" disabled={busy} onClick={() => {
      setMode(mode === 'signIn' ? 'signUp' : 'signIn');
      setMessage('');
    }}>{mode === 'signIn' ? 'Create an account' : 'Back to sign in'}</button>
    <p role="status">{message}</p>
  </form>;
}
