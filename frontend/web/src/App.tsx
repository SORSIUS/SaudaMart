import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { AccountService } from '@hisaab/core/auth/AccountService';
import { errorMessage } from '@hisaab/core/auth/errorMessage';
import { subscribeSession } from '@hisaab/core/auth/subscribeSession';
import { AccountForm } from './auth/AccountForm';
import { client } from './config/client';

const account = client && new AccountService(client);

export function App() {
  const [session, setSession] = useState<Session | null>();
  const [message, setMessage] = useState('');
  useEffect(() => client && subscribeSession(client, setSession), []);

  return <main>
    <header><h1>Scheme Hisaab</h1></header>
    {!account ? <p>Configure the Supabase URL and publishable key to connect.</p>
      : session === undefined ? <p role="status">Loading account…</p>
      : session ? <section>
        <p>{session.user.email}</p>
        <button className="secondary" onClick={() => account.signOut().catch(error => setMessage(errorMessage(error)))}>Sign out</button>
        <p role="status">{message}</p>
      </section> : <AccountForm account={account} />}
  </main>;
}
