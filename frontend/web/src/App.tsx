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
import { InventoryRepository } from '@rotating-savings-ledger/core/inventory/InventoryRepository';
import { InventoryPanel } from './inventory/InventoryPanel';

const ledger = client && new LedgerRepository(client);
const membership = client && new MembershipRepository(client);
const schemes = client && new SchemeRepository(client);
const account = client && new AccountService(client);
const inventory = client && new InventoryRepository(client);

export function App() {
  const [session, setSession] = useState<Session | null>();
  const [reset, setReset] = useState(false);
  const [message, setMessage] = useState('');
  const [inventoryUser, setInventoryUser] = useState<string>();
  useEffect(() => client && subscribeSession(client, setSession), []);

  const configured = account && schemes && membership && ledger && inventory;
  const name = session?.user.user_metadata.display_name;
  const showInventory = !!session && inventoryUser === session.user.id;
  return <>
    <header className="topbar">
      <div className="topbar-inner">
        <div className="wordmark"><span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
          <span>Rotating Savings Ledger</span>
        </div>
        {session && account && <div className="user-tools">
          <span className="account-email">{session.user.email}</span>
          <button className="secondary" onClick={() => account.signOut()
            .then(() => setInventoryUser(undefined)).catch(error => setMessage(errorMessage(error)))}>Sign out</button>
        </div>}
      </div>
    </header>
    <main className={session ? 'workspace' : 'auth-layout'}>
      {!session && <div className="auth-intro">
        <h1>Keep your committee’s accounts in order.</h1>
        <p>See what’s due, record contributions, and give every member the same view of the ledger.</p>
        <ul className="auth-features">
          <li>Contributions and due dates</li>
          <li>Payouts and correction history</li>
        </ul>
      </div>}
      {session && <h1 className="visually-hidden">Rotating Savings Ledger workspace</h1>}
      {!configured ? <section className="panel"><h2>Connect your workspace</h2><p>Configure the Supabase URL and publishable key to connect.</p></section>
        : session === undefined ? <section className="panel"><p role="status">Loading account…</p></section>
        : session ? <div>
          <p role="status">{message}</p>
          <nav className="button-row workspace-views" aria-label="Workspace">
            <button className={showInventory ? 'secondary' : undefined} aria-pressed={!showInventory}
              onClick={() => setInventoryUser(undefined)}>Savings ledger</button>
            <button className={showInventory ? undefined : 'secondary'} aria-pressed={showInventory}
              onClick={() => setInventoryUser(session.user.id)}>Inventory</button>
          </nav>
          {showInventory ? <InventoryPanel key={session.user.id} repository={inventory} userId={session.user.id} />
            : <SchemeDashboard key={session.user.id} repository={schemes} membership={membership} ledger={ledger}
              userId={session.user.id} defaultDisplayName={typeof name === 'string' ? name.slice(0, 80) : ''} />}
        </div> : <section className="panel auth-panel">
          {reset && recovery ? <RecoveryForm recovery={recovery} onBack={changed => {
            setReset(false);
            setMessage(changed ? 'Password updated. Sign in with your new password.' : '');
          }} /> : <>
            <AccountForm account={account} />
            {recovery && <button className="text-button" onClick={() => { setMessage(''); setReset(true); }}>Forgot password?</button>}
            <p role="status">{message}</p>
          </>}
        </section>}
    </main>
  </>;
}
