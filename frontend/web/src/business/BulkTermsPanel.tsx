import { useState } from 'react';
import { formatPKR } from '@saudamart/core/schemes/formatPKR';
import { MarketplaceRequestError, type MarketplaceApi } from './api';
import { ActionForm, field, LoadState, useResource } from './controls';

type Terms = {
  version_no: number;
  packs_per_carton: number;
  carton_price_minor: number;
  minimum_paid_cartons: number;
  buy_cartons: number;
  free_cartons: number;
};
type Estimate = {
  order: { paid_cartons: number; free_cartons: number; packs_received: number } | null;
  total_minor: number | null;
  offer_version: number;
  available_cartons: number | null;
  stock_source: 'branch' | 'manual';
};

function toPaisa(amount: string) {
  const [rupees, fraction = ''] = amount.split('.');
  return Number(rupees) * 100 + Number(fraction.padEnd(2, '0'));
}

export function BulkTermsPanel({ api, path }: { api: MarketplaceApi; path: string }) {
  const { value: terms, error, refresh, replace } = useResource<Terms | null>(api, path);
  const [estimate, setEstimate] = useState<Estimate>();
  const [stockSource, setStockSource] = useState<'branch' | 'manual'>('branch');
  const currentEstimate = estimate?.offer_version === terms?.version_no ? estimate : undefined;
  if (terms === undefined) return <LoadState error={error} retry={refresh} />;
  return <>
    {terms && <p>Saved revision {terms.version_no}</p>}
    <ActionForm key={terms?.version_no ?? 0} label="Save bulk terms" submit={async data => {
      const saved = await api.request<Terms>(path, 'PUT', {
        expected_version: terms?.version_no ?? 0,
        packs_per_carton: Number(field(data, 'packs')),
        carton_price_minor: toPaisa(field(data, 'price')),
        minimum_paid_cartons: Number(field(data, 'minimum')),
        buy_cartons: Number(field(data, 'buy')),
        free_cartons: Number(field(data, 'free')),
      });
      setEstimate(undefined);
      replace(() => saved);
      return 'Bulk terms saved.';
    }}>
      <label>Packs per carton<input type="number" min={1} max={10000} name="packs" required defaultValue={terms?.packs_per_carton} /></label>
      <label>Carton price (PKR)<input name="price" inputMode="decimal" pattern="[0-9]{1,10}([.][0-9]{1,2})?"
        required defaultValue={terms && (terms.carton_price_minor / 100).toFixed(2) || undefined} /></label>
      <label>Minimum paid cartons<input type="number" min={1} max={10000} name="minimum" required defaultValue={terms?.minimum_paid_cartons ?? 1} /></label>
      <label>Buy cartons for promotion<input type="number" min={0} max={10000} name="buy" required defaultValue={terms?.buy_cartons ?? 0} /></label>
      <label>Free cartons per promotion<input type="number" min={0} max={10000} name="free" required defaultValue={terms?.free_cartons ?? 0} /></label>
      <small>Use zero for both promotion fields when there is no free-carton offer.</small>
    </ActionForm>
    {terms && <details>
      <summary>Estimate delivered order</summary>
      <p>The estimate uses saved bulk terms and your proposed delivery charge.</p>
      <ActionForm preserve label="Calculate estimate" submit={async data => {
        setEstimate(undefined);
        try {
          const result = await api.request<Estimate>(path + '/estimate', 'POST', {
            expected_version: terms.version_no,
            requested_packs: Number(field(data, 'requested')),
            ...(stockSource === 'manual' && { available_cartons: Number(field(data, 'stock')) }),
            delivery_minor: toPaisa(field(data, 'delivery')),
            budget_minor: toPaisa(field(data, 'budget')),
          });
          setEstimate(result);
          if (result.available_cartons === null) return 'Count stock for this item or enter a manual carton count.';
          return result.order ? 'Estimate ready.' : 'This offer does not fit the quantity, stock and delivered budget entered.';
        } catch (error) {
          if (error instanceof MarketplaceRequestError && error.status === 409) {
            await refresh();
            throw new Error('Saved terms changed. Check the current revision and calculate again.');
          }
          throw error;
        }
      }}>
        <label>Requested packs<input type="number" name="requested" min={1} max={1000000000} required /></label>
        <label>Stock source<select value={stockSource} onChange={event => { setStockSource(event.target.value === 'manual' ? 'manual' : 'branch'); setEstimate(undefined); }}>
          <option value="branch">Current branch stock</option><option value="manual">Manual carton count</option>
        </select></label>
        {stockSource === 'manual' && <label>Available cartons<input type="number" name="stock" min={0} max={1000000000} required /></label>}
        <label>Delivery charge (PKR)<input name="delivery" inputMode="decimal" pattern="[0-9]{1,10}([.][0-9]{1,2})?" defaultValue="0" required /></label>
        <label>Budget (PKR)<input name="budget" inputMode="decimal" pattern="[0-9]{1,10}([.][0-9]{1,2})?" required /></label>
      </ActionForm>
      {currentEstimate?.available_cartons != null && <p>{currentEstimate.available_cartons.toLocaleString()} whole cartons available · {currentEstimate.stock_source === 'branch' ? 'Branch stock' : 'Manual count'}</p>}
      {!!currentEstimate?.order && currentEstimate.total_minor !== null && <p>
        <strong>{formatPKR(currentEstimate.total_minor / 100)} delivered</strong><br />
        {currentEstimate.order.paid_cartons} paid {currentEstimate.order.paid_cartons === 1 ? 'carton' : 'cartons'} ·{' '}
        {currentEstimate.order.free_cartons} free {currentEstimate.order.free_cartons === 1 ? 'carton' : 'cartons'} ·{' '}
        {currentEstimate.order.packs_received} {currentEstimate.order.packs_received === 1 ? 'pack' : 'packs'}
      </p>}
    </details>}
  </>;
}
