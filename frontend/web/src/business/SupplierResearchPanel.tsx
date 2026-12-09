import { useState } from 'react';
import { formatPKR } from '@saudamart/core/schemes/formatPKR';
import { MarketplaceRequestError, type Business, type MarketplaceApi } from './api';
import { ActionForm, field, LoadState, useResource } from './controls';
import { SubscriptionPanel, type ResearchSubscription } from './ResearchSubscription';

type Order = { paid_cartons: number; free_cartons: number; packs_received: number; goods_minor: number; delivery_minor: number; total_minor: number };
type CitedOffer = { sheet_id: string; sheet: string; supplier: string; source: string; revision: number; order: Order | null };
type Draft = {
  id: string; status: 'draft' | 'no_match' | 'approved';
  result: {
    criteria: { query: string; product_code?: string; requested_packs: number; budget_minor: number; objective?: 'lowest_total' | 'lowest_unit_cost' };
    trace: string[]; offers: CitedOffer[]; candidates: { code: string; product: string }[];
    outcome: 'prepare_draft' | 'report_no_fit' | 'request_clarification';
  };
};
type Workspace = {
  configured: boolean; plan: 'free' | 'pro'; subscription: ResearchSubscription; runs_used: number; run_limit: number;
  imports_used: number; import_limit: number; sheet_limit: number;
  sheets: { id: string; name: string; revision: number; offers: number; searchable: boolean }[];
  drafts: Draft[];
};

const HEADER = 'product_code,product,supplier,packs_per_carton,carton_price_pkr,minimum_paid_cartons,buy_cartons,free_cartons,available_cartons,delivery_pkr';
const TEMPLATE = 'data:text/csv;charset=utf-8,' + encodeURIComponent(HEADER + '\nTEA100,Black tea 100 g,Supplier A,12,2880,1,0,0,20,0\n');
const verbs: Record<string, string> = {
  retrieve_offers: 'Retrieved supplier evidence', compare_offers: 'Compared delivered costs',
  prepare_draft: 'Prepared a draft', request_clarification: 'Requested product confirmation',
  report_no_fit: 'Checked that no offer qualifies',
};

function encodeSheet(file: File): Promise<string> {
  if (!file.size || file.size > 512 * 1024) throw new Error('Choose a CSV or text PDF up to 512 KiB.');
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.readAsDataURL(file);
  });
}

function money(input: string) {
  const [whole, fractional = ''] = input.split('.');
  return Number(whole) * 100 + Number(fractional.padEnd(2, '0'));
}

function Result({ draft, choose }: { draft: Draft; choose: (code: string) => void }) {
  const { criteria, trace, offers, candidates, outcome } = draft.result;
  const best = offers[0]?.order;
  return <>
    <p className="research-trace">{trace.map(tool => verbs[tool]).join(' · ')}</p>
    <p>{criteria.requested_packs} packs · Budget {formatPKR(criteria.budget_minor / 100)}
      {criteria.objective === 'lowest_unit_cost' ? ' · Lowest delivered cost per pack' : ' · Lowest delivered total'}
    </p>
    {best && <div className="research-choice">
      <strong>{offers[0].supplier} · {formatPKR(best.total_minor / 100)} delivered</strong>
      <p>{best.paid_cartons} paid cartons, {best.free_cartons} free, {best.packs_received} packs in total
        {criteria.objective === 'lowest_unit_cost' && ' · ' + formatPKR(best.total_minor / best.packs_received / 100) + ' per pack'}.
      </p>
    </div>}
    {outcome === 'report_no_fit' && <p>No retrieved offer meets the quantity, reported stock, and delivered budget.</p>}
    {outcome === 'request_clarification' && <p>{candidates.length
      ? 'Confirm the exact product code before the agent compares prices.'
      : 'No matching evidence. Check the product code or import a supplier sheet.'}</p>}
    {!!candidates.length && <ul className="research-offers">{candidates.map(item => <li key={item.code}>
      <button className="secondary" type="button" onClick={() => choose(item.code)}>Use {item.code}</button> {item.product}
    </li>)}</ul>}
    {!!offers.length && <ul className="research-offers" aria-label="Supplier evidence">{offers.map(offer => <li key={offer.sheet_id}>
      <strong>{offer.supplier}</strong> · {offer.order ? formatPKR(offer.order.total_minor / 100) + ' delivered' : 'Does not qualify'}
      <p>{offer.sheet} · {offer.source} · Revision {offer.revision}</p>
    </li>)}</ul>}
  </>;
}

export function SupplierResearchPanel({ api, business }: { api: MarketplaceApi; business: Business }) {
  const path = '/businesses/' + business.id + '/research';
  const { value, error, refresh } = useResource<Workspace>(api, path);
  const [code, setCode] = useState('');
  const [recent, setRecent] = useState<string>();
  const [remove, setRemove] = useState('');
  if (!value) return <LoadState error={error} retry={refresh} />;
  const owner = business.roles.includes('owner');
  const purchaser = owner || business.roles.includes('purchaser');
  const approver = owner || business.roles.includes('approver');
  return <div className="supplier-research">
    <p>{value.plan === 'pro' ? 'Pro' : 'Free'} plan · {value.runs_used} of {value.run_limit} runs this month · {value.imports_used} of {value.import_limit} imports</p>
    <SubscriptionPanel api={api} path={path} value={value.subscription} owner={owner} refresh={refresh} />
    <h4>Supplier sheets ({value.sheets.length}/{value.sheet_limit})</h4>
    {value.sheets.length ? <ul className="research-offers">{value.sheets.map(sheet => <li key={sheet.id}>
      <strong>{sheet.name}</strong> · {sheet.offers} {sheet.offers === 1 ? 'offer' : 'offers'} · Revision {sheet.revision}
      {!sheet.searchable && <p>Stored. Excluded from search by the current plan limit.</p>}
      {owner && (remove === sheet.id ? <div className="button-row">
        <ActionForm secondary label="Confirm removal" submit={async () => {
          await api.request(path + '/sheets/' + sheet.id, 'DELETE');
          setRemove(''); await refresh(); return 'Sheet removed.';
        }} />
        <button type="button" className="text-button" onClick={() => setRemove('')}>Cancel</button>
      </div> : <button type="button" className="text-button" onClick={() => setRemove(sheet.id)}
        aria-label={'Remove ' + sheet.name}>Remove</button>)}
    </li>)}</ul> : <p>No supplier evidence has been indexed for this business.</p>}
    {owner && <details>
      <summary>Import or update a supplier sheet</summary>
      <p>Use the <a href={TEMPLATE} download="supplier-template.csv">CSV template</a> or a text PDF in the documented format. Reusing a filename replaces its indexed offers.</p>
      <ActionForm label="Index supplier sheet" submit={async data => {
        const file = data.get('sheet');
        if (!(file instanceof File)) throw new Error('Choose a supplier sheet.');
        try {
          await api.request(path + '/sheets', 'POST', { name: file.name, payload: await encodeSheet(file) });
        } catch (error) {
          if (error instanceof MarketplaceRequestError && error.status === 422) {
            throw new Error('Check the filename, template, and offer values. Use one row per product code.');
          }
          throw error;
        }
        await refresh(); return 'Supplier sheet indexed.';
      }}><label>Supplier price sheet<input type="file" name="sheet" accept=".csv,.pdf" required /></label></ActionForm>
    </details>}
    {!value.configured && <p>Supplier research needs the Groq provider and a draft signing key configured on the API.</p>}
    {purchaser && value.configured && !!value.sheets.length && <section>
      <h4>Compare supplier offers</h4>
      <p>Enter the exact product code to compare prices. Leave it blank to find matching product codes first.</p>
      <ActionForm preserve label="Run supplier research" submit={async data => {
        const draft = await api.request<Draft>(path + '/runs', 'POST', {
          query: field(data, 'query'), ...(code.trim() && { product_code: code.trim().toUpperCase() }),
          requested_packs: Number(field(data, 'quantity')), budget_minor: money(field(data, 'budget')),
          objective: field(data, 'objective') || 'lowest_total',
        });
        setRecent(draft.id); await refresh(); return draft.status === 'draft' ? 'Draft ready for review.' : 'Research completed.';
      }}>
        <label>Product description<input name="query" minLength={2} maxLength={140} required /></label>
        <label>Exact product code<input value={code} onChange={event => setCode(event.target.value)} maxLength={40} /></label>
        {value.plan === 'pro' && <label>Rank by<select name="objective">
          <option value="lowest_total">Lowest delivered total</option>
          <option value="lowest_unit_cost">Lowest delivered cost per pack</option>
        </select></label>}
        <label>Requested packs<input name="quantity" type="number" min={1} max={1000000} required /></label>
        <label>Delivered budget (PKR)<input name="budget" inputMode="decimal" pattern="[0-9]{1,8}([.][0-9]{1,2})?" required /></label>
      </ActionForm>
    </section>}
    <h4>Recent research</h4>
    {value.drafts.length ? value.drafts.map(draft => <details key={draft.id} open={draft.id === recent || undefined} onToggle={event => {
      if (!event.currentTarget.open && draft.id === recent) setRecent(undefined);
    }}>
      <summary>{draft.result.criteria.query} · {draft.status === 'approved' ? 'Approved' : draft.status === 'draft' ? 'Awaiting review' : 'Research completed'}</summary>
      <Result draft={draft} choose={setCode} />
      {draft.status === 'draft' && approver && <ActionForm secondary label="Approve draft for follow-up" submit={async () => {
        await api.request(path + '/runs/' + draft.id + '/approval', 'PUT');
        await refresh(); return 'Draft approved. No order was placed.';
      }}><p>This records your approval for follow-up. The draft does not reserve stock or send an order.</p></ActionForm>}
    </details>) : <p>No completed research runs.</p>}
  </div>;
}
