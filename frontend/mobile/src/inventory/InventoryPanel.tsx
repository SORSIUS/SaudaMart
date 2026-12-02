import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import type { InventoryRepository, StockItem } from '@rotating-savings-ledger/core/inventory/InventoryRepository';
import { stockFormFields, stockFormValues, type StockFormValues } from '@rotating-savings-ledger/core/inventory/StockInput';
import { useInventory } from '@rotating-savings-ledger/core/inventory/useInventory';
import { formatPKR } from '@rotating-savings-ledger/core/schemes/formatPKR';
import { useRefreshOnResume } from '../lifecycle/useRefreshOnResume';
import { Button } from '../ui/Button';
import { ui } from '../ui/theme';

function ProductForm({ item, busy, onSave, onCancel }: {
  item?: StockItem;
  busy: boolean;
  onSave: (values: StockFormValues) => void;
  onCancel: () => void;
}) {
  const [values, setValues] = useState(() => stockFormValues(item));
  return <View style={ui.card}>
    <Text accessibilityRole="header" style={ui.strong}>{item ? 'Edit product' : 'New product'}</Text>
    {stockFormFields.filter(({ key }) => !item || (key !== 'unit' && key !== 'quantity'))
      .map(({ key, label, inputMode, maxLength }) => <View key={key}>
        <Text style={ui.quiet}>{label}</Text>
        <TextInput style={ui.input} accessibilityLabel={label} value={values[key]} editable={!busy}
          autoCapitalize={key === 'name' ? 'sentences' : 'none'} inputMode={inputMode} maxLength={maxLength}
          onChangeText={value => setValues(previous => ({ ...previous, [key]: value }))} />
      </View>)}
    <View style={ui.row}>
      <Button title="Save product" disabled={busy} onPress={() => onSave(values)} />
      <Button title="Cancel" variant="secondary" disabled={busy} onPress={onCancel} />
    </View>
  </View>;
}

export function InventoryPanel({ repository, userId }: { repository: InventoryRepository; userId: string }) {
  const { items, busy, message, refresh, save } = useInventory(repository, userId);
  const [search, setSearch] = useState('');
  const [restockOnly, setRestockOnly] = useState(false);
  const [editor, setEditor] = useState<{ kind: 'new' } | { kind: 'edit' | 'adjust'; id: string }>();
  const [amount, setAmount] = useState('');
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

  return <View style={ui.card}>
    <Text accessibilityRole="header" style={ui.heading}>Inventory</Text>
    <View style={ui.row}>
      <Button title="Refresh stock" variant="secondary" disabled={busy} onPress={refresh} />
      <Button title="Add product" disabled={busy || !items} onPress={() => setEditor({ kind: 'new' })} />
    </View>
    {!!message && <Text accessibilityLiveRegion="polite" style={ui.body}>{message}</Text>}
    {editor?.kind === 'new' && productForm()}
    {!!items?.length && <View style={{ gap: 8 }}>
      <Text style={ui.quiet}>Search by name or product code</Text>
      <TextInput style={ui.input} accessibilityLabel="Search by name or product code" value={search}
        autoCapitalize="none" onChangeText={setSearch} />
      <View style={ui.row}>
        <Button title={restockOnly ? 'Show all products' : `Needs restock (${needsRestock})`}
          variant="secondary" onPress={() => setRestockOnly(!restockOnly)} />
      </View>
    </View>}
    {!items && !message && <Text style={ui.quiet}>Loading stock…</Text>}
    {items?.length === 0 && <Text style={ui.quiet}>Add a product to track its quantity, price, and restock threshold.</Text>}
    {!!items?.length && visible?.length === 0 && <Text style={ui.quiet}>
      {restockOnly && !query ? 'No products need restocking.' : 'No products match your search.'}
    </Text>}
    {visible?.map(item => <View key={item.id} style={ui.ledgerRow}>
      <Text accessibilityRole="header" style={ui.strong}>{item.name}</Text>
      {item.code && <Text style={ui.quiet}>Code {item.code}</Text>}
      <View style={[ui.stockFacts, item.quantity <= item.low_stock && ui.warningSurface]}>
        <Text style={ui.strong}>{item.quantity.toLocaleString()} {item.unit} in stock</Text>
        {item.quantity <= item.low_stock && <Text style={[ui.quiet, ui.warningText]}>{item.quantity === 0 ? 'Out of stock' : 'Low stock'}</Text>}
        <Text style={ui.quiet}>Unit price {formatPKR(item.unit_price)} · Low at {item.low_stock.toLocaleString()}</Text>
      </View>
      <View style={ui.row}>
        <Button title="Edit product" variant="secondary" disabled={busy} onPress={() => setEditor({ kind: 'edit', id: item.id })} />
        <Button title="Adjust stock" variant="secondary" disabled={busy} onPress={() => {
          setAmount('');
          setEditor({ kind: 'adjust', id: item.id });
        }} />
      </View>
      {editor?.kind === 'edit' && editor.id === item.id && productForm(item)}
      {editor?.kind === 'adjust' && editor.id === item.id && <View style={ui.dues}>
        <Text style={ui.quiet}>Stock quantity</Text>
        <TextInput style={ui.input} accessibilityLabel="Stock quantity" value={amount} onChangeText={setAmount}
          editable={!busy} inputMode="numeric" maxLength={10} />
        <View style={ui.row}>
          <Button title="Stock in" disabled={busy} onPress={async () => {
            if (await save(() => repository.adjust(item, amount, 1))) setEditor(undefined);
          }} />
          <Button title="Stock out" disabled={busy} variant="secondary" onPress={async () => {
            if (await save(() => repository.adjust(item, amount, -1))) setEditor(undefined);
          }} />
          <Button title="Cancel" disabled={busy} variant="secondary" onPress={() => setEditor(undefined)} />
        </View>
      </View>}
    </View>)}
  </View>;
}
