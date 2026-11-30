import type { PasswordRecovery } from '@rotating-savings-ledger/core/auth/PasswordRecovery';
import { useRecovery } from '@rotating-savings-ledger/core/auth/useRecovery';

export function RecoveryForm({ recovery, onBack }: { recovery: PasswordRecovery; onBack: (reset: boolean) => void }) {
  const state = useRecovery(recovery);
  return <form onSubmit={event => {
    event.preventDefault();
    void state.submit(() => onBack(true));
  }}>
    <h2>Reset password</h2>
    <label>Email<input type="email" required value={state.email} onChange={event => state.setEmail(event.target.value)} readOnly={state.sent} /></label>
    {state.sent && <>
      <label>Email code<input autoComplete="one-time-code" inputMode="numeric" required value={state.code} onChange={event => state.setCode(event.target.value)} /></label>
      <label>New password<input type="password" autoComplete="new-password" minLength={8} required value={state.password} onChange={event => state.setPassword(event.target.value)} /></label>
    </>}
    <button disabled={state.busy}>{state.sent ? 'Set password' : 'Send reset code'}</button>
    <button type="button" className="secondary" disabled={state.busy} onClick={() => onBack(false)}>Back to sign in</button>
    <p role="status">{state.message}</p>
  </form>;
}
