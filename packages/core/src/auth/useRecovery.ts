import { useState } from 'react';
import { errorMessage } from './errorMessage.ts';
import type { PasswordRecovery } from './PasswordRecovery.ts';

export function useRecovery(recovery: PasswordRecovery) {
  const [sent, setSent] = useState(false);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(onReset: () => void) {
    setBusy(true);
    setMessage('');
    try {
      if (sent) {
        await recovery.reset(email, code, password);
        onReset();
      } else {
        await recovery.send(email);
        setSent(true);
        setMessage('If an account exists, a code will arrive by email.');
      }
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return { sent, email, setEmail, code, setCode, password, setPassword, message, busy, submit };
}
