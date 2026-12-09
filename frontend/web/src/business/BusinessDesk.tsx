import './business.css';
import { lazy, Suspense, useRef, useState } from 'react';
import { capabilities, roleName, type Business, type Capability, type MarketplaceApi, type Profile } from './api';
import { ActionForm, field, LoadState, useResource } from './controls';
import { BranchStockPanel } from './BranchStockPanel';
import { CatalogPanel } from './CatalogPanel';
import { TeamPanel, ReviewPanel } from './TeamPanel';

const SupplierResearchPanel = lazy(() => import('./SupplierResearchPanel').then(module => ({ default: module.SupplierResearchPanel })));

const ResearchPlanAdmin = lazy(() => import('./ResearchPlanAdmin').then(module => ({ default: module.ResearchPlanAdmin })));

function BusinessRecord({ api, business, reload }: { api: MarketplaceApi; business: Business; reload: () => Promise<void> }) {
  const owner = business.roles.includes('owner');
  const [researchOpen, setResearchOpen] = useState(false);
  const [stockOpen, setStockOpen] = useState(false);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [teamOpen, setTeamOpen] = useState(false);
  const path = '/businesses/' + business.id;
  return <article className="register">
    <header className="register-head"><h2>{business.public_name}</h2><p>{business.roles.map(roleName).join(' · ')}</p></header>
    <section><h3>Dispatch locations</h3>
      {business.locations.length ? <dl className="register-lines">{business.locations.map(l => <div key={l.id}>
        <dt>{l.label}</dt><dd>{l.dispatch_area}</dd></div>)}</dl> : <p>{owner ? 'Add the first branch or pickup point.' : 'Your owner can assign you a branch.'}</p>}
      {owner && <details><summary>Add a location</summary><ActionForm label="Save location" submit={async data => {
        await api.request(path + '/locations', 'POST', { label: field(data, 'label'), dispatch_area: field(data, 'area') });
        await reload(); return 'Location saved.';
      }}><label>Branch name<input name="label" maxLength={100} required /></label><label>Dispatch area<input name="area" maxLength={120} required /></label></ActionForm></details>}
    </section>
    <section><h3>Trade permissions</h3>
      <dl className="register-lines">{(Object.keys(capabilities) as Capability[]).map(key => {
        const status = business.capabilities[key];
        return <div key={key}><dt>{capabilities[key]}</dt><dd>{status || 'Not requested'}
          {owner && (!status || status === 'rejected') && <ActionForm secondary label={'Request ' + (key === 'sell' ? 'seller' : 'trade buyer') + ' review'} submit={async () => {
            await api.request(path + '/verifications', 'POST', { capability: key }); await reload(); return 'Request submitted.';
          }} />}</dd></div>;
      })}</dl>
    </section>
    {(owner || business.roles.includes('catalog_manager')) && <section><h3>Catalog drafts</h3>
      <details onToggle={event => setCatalogOpen(event.currentTarget.open)}>
        <summary>Manage location drafts</summary>{catalogOpen && <CatalogPanel api={api} business={business} />}
      </details>
    </section>}
    {(owner || business.roles.includes('stock_clerk') || business.roles.includes('catalog_manager')) &&
      <section><h3>Branch stock</h3><details onToggle={event => setStockOpen(event.currentTarget.open)}>
        <summary>View branch inventory</summary>{stockOpen && <BranchStockPanel api={api} business={business} />}
      </details></section>}
    {(owner || business.roles.includes('purchaser') || business.roles.includes('approver')) &&
      <section><h3>Supplier research</h3>
        <details onToggle={event => setResearchOpen(event.currentTarget.open)}><summary>Open supplier research</summary>
          {researchOpen && <Suspense fallback={<p role="status">Loading supplier research…</p>}><SupplierResearchPanel api={api} business={business} /></Suspense>}
        </details>
      </section>}
    {owner && <section><h3>Staff and invitations</h3><details open={teamOpen} onToggle={event => setTeamOpen(event.currentTarget.open)}>
      <summary>Manage team access</summary>{teamOpen && <TeamPanel api={api} business={business} />}
    </details></section>}
  </article>;
}

export function BusinessDesk({ api }: { api: MarketplaceApi }) {
  const { value: profile, error, refresh } = useResource<Profile>(api, '/me');
  const [selected, select] = useState('');
  const creation = useRef<{ details: string; key: string } | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [plansOpen, setPlansOpen] = useState(false);
  const business = profile?.businesses.find(b => b.id === selected || b.membership_id === selected) ?? profile?.businesses[0];
  return <div className="business-desk">
    <header className="desk-title"><h2>Business desk</h2><p>Branches, people and trade permissions</p></header>
    {!profile ? <LoadState error={error} retry={refresh} /> : <div className="desk-layout">
      <aside aria-label="Business directory">
        <h3>Your businesses</h3>
        {profile.businesses.length ? <ul className="directory">{profile.businesses.map(b => <li key={b.id}>
          <button type="button" aria-pressed={b.id === business?.id} onClick={() => select(b.id)}>{b.public_name}</button>
        </li>)}</ul> : <p>You have no business memberships yet.</p>}
        <details open={!profile.businesses.length || undefined} key={profile.businesses.length ? 'directory' : 'empty'}><summary>Register a business</summary>
          <ActionForm label="Create business" submit={async data => {
            const names = { legal_name: field(data, 'legal'), public_name: field(data, 'public') };
            const details = JSON.stringify(names);
            if (creation.current?.details !== details) creation.current = { details, key: crypto.randomUUID() };
            const result = await api.request<{ id: string }>('/businesses', 'POST', { ...names, creation_key: creation.current.key });
            creation.current = null; select(result.id); await refresh(); return 'Business registered.';
          }}><label>Registered business name<input name="legal" maxLength={150} required /></label>
            <label>Public shop name<input name="public" maxLength={100} required /></label></ActionForm>
        </details>
        <details><summary>Join with an invitation</summary><ActionForm label="Join business" submit={async data => {
          const result = await api.request<{ membership_id: string }>('/invites/accept', 'POST', { code: field(data, 'code') });
          await refresh(); select(result.membership_id); return 'Invitation accepted.';
        }}><label>Invitation code<input name="code" autoCapitalize="none" spellCheck={false} maxLength={36} required /></label></ActionForm></details>
      </aside>
      <div>{business ? <BusinessRecord key={business.id} api={api} business={business} reload={refresh} />
        : <div className="register blank-register"><h3>Open your shop desk</h3><p>Register your shop as its owner, or join an existing business with the code your employer shared.</p></div>}
        {profile.can_manage_plans && <details className="review-access" onToggle={event => setPlansOpen(event.currentTarget.open)}>
          <summary>Research plan administration</summary>
          {plansOpen && <Suspense fallback={<p role="status">Loading plans…</p>}><ResearchPlanAdmin api={api} /></Suspense>}
        </details>}
        {profile.can_review && <details className="review-access" onToggle={event => setReviewOpen(event.currentTarget.open)}><summary>Assigned verification cases</summary>
          {reviewOpen && <ReviewPanel api={api} />}</details>}
      </div>
    </div>}
  </div>;
}
