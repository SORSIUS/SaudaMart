import { LedgerRepository } from '@saudamart/core/ledger/LedgerRepository';
import { MembershipRepository } from '@saudamart/core/schemes/MembershipRepository';
import { lazy, Suspense, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { AccountService } from '@saudamart/core/auth/AccountService';
import { errorMessage } from '@saudamart/core/auth/errorMessage';
import { subscribeSession } from '@saudamart/core/auth/subscribeSession';
import { AccountForm } from './auth/AccountForm';

import { SchemeRepository } from '@saudamart/core/schemes/SchemeRepository';
import { RecoveryForm } from './auth/RecoveryForm';
import { client, recovery } from './config/client';
import { InventoryRepository } from '@saudamart/core/inventory/InventoryRepository';

import welcomeImage from './assets/ledger-welcome.webp';

const InventoryPanel = lazy(() => import('./inventory/InventoryPanel').then(m => ({ default: m.InventoryPanel })));
const SchemeDashboard = lazy(() => import('./schemes/SchemeDashboard').then(m => ({ default: m.SchemeDashboard })));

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
  const [activeScheme, setActiveScheme] = useState<{ userId: string; id: string }>();
  useEffect(() => client && subscribeSession(client, setSession), []);

  const configured = account && schemes && membership && ledger && inventory;
  const name = session?.user.user_metadata.display_name;
  const showInventory = !!session && inventoryUser === session.user.id;
  function openWorkspace(next: 'ledger' | 'inventory') {
    if (showInventory === (next === 'inventory')) return;
    setInventoryUser(next === 'inventory' ? session?.user.id : undefined);
    window.scrollTo(0, 0);
  }
  return <>
    {session && <a className="skip-link" href="#workspace">Skip to workspace</a>}
    <header className={session ? 'topbar topbar-workspace' : 'topbar'}>
      <div className="topbar-inner">
        <div className="wordmark"><span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
          <span>SaudaMart</span>
        </div>
        {session && <nav className="workspace-views" aria-label="Workspace">
          <button type="button" aria-pressed={!showInventory}
            onClick={() => openWorkspace('ledger')}>Savings ledger</button>
          <button type="button" aria-pressed={showInventory}
            onClick={() => openWorkspace('inventory')}>Inventory</button>
        </nav>}
        {session && account && <div className="user-tools">
          <span className="account-email">{session.user.email}</span>
          <button className="secondary" onClick={() => account.signOut().then(() => {
            setInventoryUser(undefined);
            setActiveScheme(undefined);
          }).catch(error => setMessage(errorMessage(error)))}>Sign out</button>
        </div>}
      </div>
    </header>
    <main id="workspace" tabIndex={-1} className={session ? 'workspace' : 'auth-layout'}>
      {session === null && <div className="auth-intro">
        <div className="auth-copy">
          <h1>Your shop desk</h1>
          <p>Sign in to manage stock, check your ledger and work with your team.</p>
        </div>
        <img className="auth-image" src={welcomeImage} alt="" width="1220" height="813" />
      </div>}
      {session && <h1 className="visually-hidden">SaudaMart workspace</h1>}
      {!configured ? <section className="panel"><h2>Connect your workspace</h2><p>Configure the Supabase URL and publishable key to connect.</p></section>
        : session === undefined ? <section className="panel"><p role="status">Loading account…</p></section>
        : session ? <div>
          <p role="status">{message}</p>
          <Suspense fallback={<p role="status">Opening workspace…</p>}>
          {showInventory ? <InventoryPanel key={session.user.id} repository={inventory} userId={session.user.id} />
            : <SchemeDashboard key={session.user.id} repository={schemes} membership={membership} ledger={ledger}
              userId={session.user.id} defaultDisplayName={typeof name === 'string' ? name.slice(0, 80) : ''}
              selected={activeScheme?.userId === session.user.id ? activeScheme.id : undefined}
              onSelect={id => setActiveScheme({ userId: session.user.id, id })} />}
          </Suspense>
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
