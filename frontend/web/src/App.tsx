import { LedgerRepository } from '@rotating-savings-ledger/core/ledger/LedgerRepository';
import { MembershipRepository } from '@rotating-savings-ledger/core/schemes/MembershipRepository';
import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { AccountService } from '@rotating-savings-ledger/core/auth/AccountService';
import { errorMessage } from '@rotating-savings-ledger/core/auth/errorMessage';
import { subscribeSession } from '@rotating-savings-ledger/core/auth/subscribeSession';
import { AccountForm } from './auth/AccountForm';
import { SchemeDashboard } from './schemes/SchemeDashboard';
import { SchemeRepository } from '@rotating-savings-ledger/core/schemes/SchemeRepository';
import { RecoveryForm } from './auth/RecoveryForm';
import { client, recovery } from './config/client';

const ledger = client && new LedgerRepository(client);
const membership = client && new MembershipRepository(client);
const schemes = client && new SchemeRepository(client);
const account = client && new AccountService(client);

export function App() {
  const [session, setSession] = useState<Session | null>();
  const [reset, setReset] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => client && subscribeSession(client, setSession), []);

  return <main>
    <header><h1>Rotating-Savings-Ledger</h1></header>
    {!account || !schemes || !membership || !ledger ? <p>Configure the Supabase URL and publishable key to connect.</p>
      : session === undefined ? <p role="status">Loading account…</p>
      : session ? <section>
        <p>{session.user.email}</p>
        <button className="secondary" onClick={() => account.signOut().catch(error => setMessage(errorMessage(error)))}>Sign out</button>
        <p role="status">{message}</p>
        <SchemeDashboard key={session.user.id} repository={schemes} membership={membership} ledger={ledger} userId={session.user.id} />
      </section> : reset && recovery ? <RecoveryForm recovery={recovery} onBack={changed => {
        setReset(false);
        setMessage(changed ? 'Password updated. Sign in with your new password.' : '');
      }} /> : <>
        <AccountForm account={account} />
        {recovery && <button className="secondary" onClick={() => setReset(true)}>Forgot password?</button>}
        <p role="status">{message}</p>
      </>}
  </main>;
}
