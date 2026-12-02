import { useState } from 'react';

export function InvitationCode({ code }: { code: string }) {
  const [message, setMessage] = useState('');

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setMessage('Invitation code copied.');
    } catch {
      setMessage('Select the code above and copy it manually.');
    }
  }

  return <div className="invitation-result">
    <p>Share this single-use code within 24 hours <code>{code}</code></p>
    <button className="secondary" onClick={copy}>Copy invitation code</button>
    <p role="status">{message}</p>
  </div>;
}
