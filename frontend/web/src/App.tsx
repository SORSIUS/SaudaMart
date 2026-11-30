import { LedgerRepository } from '@hisaab/core/ledger/LedgerRepository';
import { MembershipRepository } from '@hisaab/core/schemes/MembershipRepository';
import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { AccountService } from '@hisaab/core/auth/AccountService';
import { errorMessage } from '@hisaab/core/auth/errorMessage';
import { subscribeSession } from '@hisaab/core/auth/subscribeSession';
import { AccountForm } from './auth/AccountForm';
import { SchemeDashboard } from './schemes/SchemeDashboard';
import { SchemeRepository } from '@hisaab/core/schemes/SchemeRepository';
import { client } from './config/client';

const ledger = client && new LedgerRepository(client);
const membership = client && new MembershipRepository(client);
const schemes = client && new SchemeRepository(client);
const account = client && new AccountService(client);

export function App() {
  const [session, setSession] = useState<Session | null>();
  const [message, setMessage] = useState('');
  useEffect(() => client && subscribeSession(client, setSession), []);

  return <main>
    <header><h1>Scheme Hisaab</h1></header>
    {!account || !schemes || !membership || !ledger ? <p>Configure the Supabase URL and publishable key to connect.</p>
      : session === undefined ? <p role="status">Loading account…</p>
      : session ? <section>
        <p>{session.user.email}</p>
        <button className="secondary" onClick={() => account.signOut().catch(error => setMessage(errorMessage(error)))}>Sign out</button>
        <p role="status">{message}</p>
        <SchemeDashboard key={session.user.id} repository={schemes} membership={membership} ledger={ledger} userId={session.user.id} />
      </section> : <AccountForm account={account} />}
  </main>;
}
