import { useState } from 'react';
import type { InventoryRepository, StockItem } from '@rotating-savings-ledger/core/inventory/InventoryRepository';
import { stockFormFields, stockFormValues, type StockFormValues } from '@rotating-savings-ledger/core/inventory/StockInput';
import { useInventory } from '@rotating-savings-ledger/core/inventory/useInventory';
import { formatPKR } from '@rotating-savings-ledger/core/schemes/formatPKR';
import { useRefreshOnResume } from '../lifecycle/useRefreshOnResume';

function ProductForm({ item, busy, onSave, onCancel }: {
  item?: StockItem;
  busy: boolean;
  onSave: (values: StockFormValues) => void;
  onCancel: () => void;
}) {
  const defaults = stockFormValues(item);
  return <form className="inventory-form" onSubmit={event => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const values = { ...defaults };
    for (const { key } of stockFormFields) {
      const value = fields.get(key);
      if (typeof value === 'string') values[key] = value;
    }
    onSave(values);
  }}>
    <h3>{item ? 'Edit product' : 'New product'}</h3>
    <div className="inventory-fields">{stockFormFields.filter(({ key }) =>
      !item || (key !== 'unit' && key !== 'quantity')
    ).map(({ key, label, inputMode, maxLength }) => <label key={key}>
      {label}<input name={key} defaultValue={defaults[key]} inputMode={inputMode} maxLength={maxLength}
        autoFocus={key === 'name'} required={key !== 'code'} />
    </label>)}</div>
    <div className="button-row">
      <button disabled={busy}>Save product</button>
      <button className="secondary" type="button" disabled={busy} onClick={onCancel}>Cancel</button>
    </div>
  </form>;
}

export function InventoryPanel({ repository, userId }: { repository: InventoryRepository; userId: string }) {
  const { items, busy, message, refresh, save } = useInventory(repository, userId);
  const [search, setSearch] = useState('');
  const [restockOnly, setRestockOnly] = useState(false);
  const [editor, setEditor] = useState<{ kind: 'new' } | { kind: 'edit' | 'adjust'; id: string }>();
  useRefreshOnResume(refresh);
  const query = search.trim().toLowerCase();
  const needsRestock = items?.filter(item => item.quantity <= item.low_stock).length ?? 0;
  const visible = items?.filter(item =>
    (!restockOnly || item.quantity <= item.low_stock) &&
    (item.name.toLowerCase().includes(query) || item.code?.toLowerCase().includes(query)));

  function productForm(item?: StockItem) {
    return <ProductForm item={item} busy={busy} onCancel={() => setEditor(undefined)}
      onSave={async values => {
        if (await save(() => repository.save(userId, values, item?.id))) setEditor(undefined);
      }} />;
  }

  return <section className="inventory-panel" aria-labelledby="inventory-heading">
    <div className="inventory-heading">
      <div>
        <h2 id="inventory-heading">Inventory</h2>
        <p>Private to your account</p>
      </div>
      <div className="button-row">
        <button className="secondary" type="button" disabled={busy} onClick={refresh}>Refresh stock</button>
        <button type="button" disabled={busy || !items} onClick={() => setEditor({ kind: 'new' })}>Add product</button>
      </div>
    </div>
    <p role="status">{message}</p>
    {editor?.kind === 'new' && productForm()}
    {!!items?.length && <div className="inventory-toolbar">
      <label>Search by name or product code
        <input type="search" value={search} onChange={event => setSearch(event.target.value)} />
      </label>
      <button className="secondary filter-pill" type="button" aria-pressed={restockOnly}
        onClick={() => setRestockOnly(!restockOnly)}>
        Needs restock <span>{needsRestock}</span>
      </button>
    </div>}
    {!items && !message && <p role="status">Loading stock…</p>}
    {items?.length === 0 && <div className="panel inventory-empty">
      <h3>No products yet.</h3>
      <p>Add a product to track its quantity, price, and restock threshold.</p>
    </div>}
    {!!items?.length && visible?.length === 0 && <p className="panel">
      {restockOnly && !query ? 'No products need restocking.' : 'No products match your search.'}
    </p>}
    <div className="stock-grid">{visible?.map(item => <article className="panel stock-card" key={item.id}>
      <div className="section-heading"><h3>{item.name}</h3>
        {item.quantity <= item.low_stock && <span className="round-status">{item.quantity === 0 ? 'Out of stock' : 'Low stock'}</span>}
      </div>
      {item.code && <p className="round-meta">Code {item.code}</p>}
      <div className="stock-facts">
        <p><strong>{item.quantity.toLocaleString()} {item.unit} in stock</strong></p>
        <p className="round-meta">Unit price {formatPKR(item.unit_price)} · Low at {item.low_stock.toLocaleString()}</p>
      </div>
      <div className="button-row">
        <button className="secondary" type="button" disabled={busy} onClick={() => setEditor({ kind: 'edit', id: item.id })}>Edit product</button>
        <button className="secondary" type="button" disabled={busy}
          aria-expanded={editor?.kind === 'adjust' && editor.id === item.id}
          onClick={() => setEditor({ kind: 'adjust', id: item.id })}>Adjust stock</button>
      </div>
      {editor?.kind === 'edit' && editor.id === item.id && productForm(item)}
      {editor?.kind === 'adjust' && editor.id === item.id && <form className="stock-adjustment" onSubmit={async event => {
        event.preventDefault();
        const form = event.currentTarget;
        const button = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
        if (!button) return;
        const amount = String(new FormData(form).get('amount'));
        if (await save(() => repository.adjust(item, amount, button.value === 'out' ? -1 : 1))) setEditor(undefined);
      }}>
        <label>Stock quantity<input name="amount" inputMode="numeric" maxLength={10} autoFocus required /></label>
        <div className="button-row">
          <button name="direction" value="in" disabled={busy}>Stock in</button>
          <button name="direction" value="out" className="secondary" disabled={busy}>Stock out</button>
          <button type="button" className="secondary" disabled={busy} onClick={() => setEditor(undefined)}>Cancel</button>
        </div>
      </form>}
    </article>)}</div>
  </section>;
}
