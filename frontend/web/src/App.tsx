import { LedgerRepository } from '@saudamart/core/ledger/LedgerRepository';
import { MembershipRepository } from '@saudamart/core/schemes/MembershipRepository';
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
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

import { MarketplaceApi } from './business/api';

const BusinessDesk = lazy(() => import('./business/BusinessDesk').then(m => ({ default: m.BusinessDesk })));
const views = { business: 'Business desk', inventory: 'Inventory', ledger: 'Savings ledger' } as const;
type View = keyof typeof views;
function currentView(): View {
  const hash = window.location.hash.slice(1);
  if (hash === 'ledger-rounds' || hash === 'scheme-members') return 'ledger';
  return hash === 'inventory' || hash === 'ledger' ? hash : 'business';
}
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
  const [view, setView] = useState<View>(currentView);
  useEffect(() => {
    const changed = () => {
      setView(currentView());
      if (Object.hasOwn(views, window.location.hash.slice(1))) window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', changed);
    return () => window.removeEventListener('hashchange', changed);
  }, []);
  const userId = session?.user.id;
  const api = useMemo(() => client && userId ? new MarketplaceApi(client, userId) : undefined, [userId]);
  const [activeScheme, setActiveScheme] = useState<{ userId: string; id: string }>();
  useEffect(() => client && subscribeSession(client, setSession), []);

  const configured = account && schemes && membership && ledger && inventory;
  const name = session?.user.user_metadata.display_name;

  return <>
    {session && <a className="skip-link" href="#workspace" onClick={event => { event.preventDefault(); document.getElementById('workspace')?.focus(); }}>Skip to workspace</a>}
    <header className={session ? 'topbar topbar-workspace' : 'topbar'}>
      <div className="topbar-inner">
        <div className="wordmark"><span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
          <span>SaudaMart</span>
        </div>
        {session && <nav className="workspace-views" aria-label="Workspace">
          {(Object.entries(views) as [View, string][]).map(([id, label]) => <a key={id} href={'#' + id}
            aria-current={id === view ? 'page' : undefined}>{label}</a>)}
        </nav>}
        {session && account && <div className="user-tools">
          <span className="account-email">{session.user.email}</span>
          <button className="secondary" onClick={() => account.signOut().then(() => {
            window.history.replaceState(null, '', window.location.pathname + window.location.search);
            setView('business');
            setMessage('');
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
        <picture className="auth-picture">
          <source media="(min-width: 761px)" srcSet={welcomeImage} />
          <img className="auth-image" alt="" width="1220" height="813" />
        </picture>
      </div>}
      {session && <h1 className="visually-hidden">SaudaMart workspace</h1>}
      {!configured ? <section className="panel"><h2>Connect your workspace</h2><p>Configure the Supabase URL and publishable key to connect.</p></section>
        : session === undefined ? <section className="panel"><p role="status">Loading account…</p></section>
        : session ? <div>
          <p role="status">{message}</p>
          <Suspense fallback={<p role="status">Opening workspace…</p>}>
          {view === 'business' && api ? <BusinessDesk key={session.user.id} api={api} />
            : view === 'inventory' ? <InventoryPanel key={session.user.id} repository={inventory} userId={session.user.id} />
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
