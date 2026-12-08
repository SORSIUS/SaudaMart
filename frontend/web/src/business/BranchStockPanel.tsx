import { useId, useRef, useState } from 'react';
import { MarketplaceRequestError, type Business, type MarketplaceApi } from './api';
import { ActionForm, field, LoadState, useResource } from './controls';

type StockItem = { id: string; name: string; merchant_code: string; pack_amount: string; available_packs: number | null };
type StockHistory = {
  available_packs: number | null;
  movements: { id: string; delta_packs: number; balance_after: number; reason: string; recorded_at: string }[];
};

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const units = (packs: number | null) => packs === null ? 'Not counted' : packs === 1 ? '1 pack' : packs.toLocaleString() + ' packs';

function StockDetail({ api, path, canAdjust, onSaved }: {
  api: MarketplaceApi; path: string; canAdjust: boolean; onSaved: (packs: number | null) => void;
}) {
  const { value: history, error, refresh, replace } = useResource<StockHistory>(api, path);
  const pending = useRef<{ details: string; key: string } | null>(null);
  const noteId = useId();
  if (!history) return <LoadState error={error} retry={refresh} />;
  return <>
    {canAdjust && <ActionForm label="Record stock movement" submit={async data => {
      const quantity = Number(field(data, 'quantity'));
      const movement = { delta_packs: field(data, 'direction') === 'out' ? -quantity : quantity, reason: field(data, 'reason') };
      const details = JSON.stringify(movement);
      if (pending.current?.details !== details) pending.current = { details, key: crypto.randomUUID() };
      try {
        const saved = await api.request<StockHistory>(path, 'POST', { ...movement, operation_id: pending.current.key });
        pending.current = null;
        replace(() => saved);
        onSaved(saved.available_packs);
        return 'Movement recorded. Balance ' + units(saved.available_packs) + '.';
      } catch (error) {
        if (error instanceof MarketplaceRequestError && error.status === 409) {
          await refresh();
          throw new Error('Movement conflicts with the current balance. Check the quantity and try again.');
        }
        throw error;
      }
    }}>
      <label>Movement<select name="direction"><option value="in">Stock in</option><option value="out">Stock out</option></select></label>
      <label>Quantity in packs<input type="number" name="quantity" min={1} max={1000000000} required aria-describedby={noteId} /></label>
      <small id={noteId}>Count individual saleable packs. Include any loose packs.</small>
      <label>Reason<input name="reason" maxLength={200} required /></label>
    </ActionForm>}
    <h4>Recent movements</h4>
    {history.movements.length ? <ul className="stock-movements">{history.movements.map(movement => <li key={movement.id}>
      <strong>{movement.delta_packs > 0 ? '+' : '−'}{units(Math.abs(movement.delta_packs))}</strong>
      <p>{movement.reason} · {units(movement.balance_after)} after movement</p>
      <time dateTime={movement.recorded_at}>{dateFormat.format(new Date(movement.recorded_at))}</time>
    </li>)}</ul> : <p>No stock movements recorded.</p>}
  </>;
}

function StockList({ api, path, canAdjust }: { api: MarketplaceApi; path: string; canAdjust: boolean }) {
  const { value: items, error, refresh, replace } = useResource<StockItem[]>(api, path);
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  if (!items) return <LoadState error={error} retry={refresh} />;
  if (!items.length) return <p>No catalog items at this location. Add a catalog draft before recording stock.</p>;
  const search = query.trim().toLocaleLowerCase();
  const matches = items.filter(item => (item.name + ' ' + item.merchant_code).toLocaleLowerCase().includes(search));
  return <>
    <div className="stock-toolbar">
      <label>Find stock by product or code<input type="search" value={query} onChange={event => setQuery(event.target.value)} /></label>
      <p role="status">{matches.length} of {items.length} items</p>
    </div>
    {matches.length ? <ul className="staff-list branch-stock-list">{matches.map(item => <li key={item.id}>
      <div className="stock-row"><strong>{item.name} · {item.pack_amount}</strong><span>{units(item.available_packs)}</span></div>
      <p>{item.merchant_code}</p>
      <details onToggle={event => {
        const open = event.currentTarget.open;
        setExpanded(previous => ({ ...previous, [item.id]: open }));
      }}>
        <summary>{item.merchant_code} stock activity</summary>
        {expanded[item.id] && <StockDetail api={api} path={path + '/' + item.id} canAdjust={canAdjust}
          onSaved={packs => replace(current => current?.map(row => row.id === item.id ? { ...row, available_packs: packs } : row))} />}
      </details>
    </li>)}</ul> : <p>No stock items match this search.</p>}
  </>;
}

export function BranchStockPanel({ api, business }: { api: MarketplaceApi; business: Business }) {
  const [selected, select] = useState('');
  const location = business.locations.find(item => item.id === selected) ?? business.locations[0];
  const canAdjust = business.roles.includes('owner') || business.roles.includes('stock_clerk');
  if (!location) return <p>Stock becomes available when you have access to a dispatch location.</p>;
  const path = '/businesses/' + business.id + '/locations/' + location.id + '/stock';
  return <>
    <label>Stock location<select value={location.id} onChange={event => select(event.target.value)}>
      {business.locations.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
    </select></label>
    <StockList key={path} api={api} path={path} canAdjust={canAdjust} />
  </>;
}
