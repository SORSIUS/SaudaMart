import { useState } from 'react';
import { BulkTermsPanel } from './BulkTermsPanel';
import type { Business, MarketplaceApi } from './api';
import { ActionForm, field, LoadState, useResource } from './controls';

type Draft = { id: string; canonical_code: string; merchant_code: string; name: string; pack_amount: string };

function DraftTerms({ api, draft, path }: { api: MarketplaceApi; draft: Draft; path: string }) {
  const [open, setOpen] = useState(false);
  return <details onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>Bulk terms for {draft.merchant_code}</summary>
    {open && <BulkTermsPanel api={api} path={path + '/' + draft.id + '/bulk-terms'} />}
  </details>;
}

function Drafts({ api, path }: { api: MarketplaceApi; path: string }) {
  const { value: drafts, error, refresh } = useResource<Draft[]>(api, path);
  if (!drafts) return <LoadState error={error} retry={refresh} />;
  return <>
    {drafts.length ? <ul className="staff-list">{drafts.map(draft => <li key={draft.id}>
      <strong>{draft.name} · {draft.pack_amount}</strong>
      <p>{draft.merchant_code} <small>({draft.canonical_code})</small></p>
      <DraftTerms api={api} draft={draft} path={path} />
    </li>)}</ul> : <p>No drafts at this location.</p>}
    <ActionForm label="Save catalog draft" submit={async data => {
      await api.request(path, 'POST', { canonical_code: field(data, 'product'), merchant_code: field(data, 'merchant') });
      await refresh();
      return 'Catalog draft saved.';
    }}>
      <label>Canonical product code<input name="product" maxLength={80} required aria-describedby="canonical-code-help" /></label>
      <small id="canonical-code-help">Use the exact product code provided by SaudaMart catalog support.</small>
      <label>Your stock code<input name="merchant" maxLength={80} required /></label>
    </ActionForm>
  </>;
}

export function CatalogPanel({ api, business }: { api: MarketplaceApi; business: Business }) {
  const [requested, select] = useState('');
  const location = business.locations.find(item => item.id === requested) ?? business.locations[0];
  if (!location) return <p>Catalog drafts require access to a dispatch location.</p>;
  const path = '/businesses/' + business.id + '/locations/' + location.id + '/catalog';
  return <>
    <label>Catalog location<select value={location.id} onChange={event => select(event.target.value)}>
      {business.locations.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
    </select></label>
    <Drafts key={path} api={api} path={path} />
  </>;
}
