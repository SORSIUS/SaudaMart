import type { SupabaseClient } from '@supabase/supabase-js';
import { newStockItem, productDetails, stockQuantity, type StockFormValues } from './StockInput.ts';

export type StockItem = {
  id: string;
  name: string;
  code: string | null;
  unit: string;
  unit_price: number;
  quantity: number;
  low_stock: number;
  stock_revision: number;
};

export class InventoryRepository {
  private readonly client: SupabaseClient;

  constructor(client: SupabaseClient) {
    this.client = client;
  }

  async list(userId: string) {
    const items: StockItem[] = [];
    const pageSize = 250;
    let cursor: string | undefined;
    for (;;) {
      const query = this.client.from('stock_items')
        .select('id,name,code,unit,unit_price,quantity,low_stock,stock_revision')
        .eq('owner_id', userId);
      const page = cursor ? query.gt('id', cursor) : query;
      const { data, error } = await page.order('id').limit(pageSize).returns<StockItem[]>();
      if (error) throw error;
      items.push(...data);
      if (data.length < pageSize) break;
      cursor = data.at(-1)?.id;
    }
    return items.sort((a, b) => a.name.localeCompare(b.name) || (a.code ?? '').localeCompare(b.code ?? ''));
  }

  async save(userId: string, values: StockFormValues, id?: string) {
    const { error } = id
      ? await this.client.from('stock_items').update(productDetails.parse(values))
        .eq('owner_id', userId).eq('id', id).select('id').single()
      : await this.client.from('stock_items').insert({ ...newStockItem.parse(values), owner_id: userId });
    if (error?.code === '23505') throw new Error('This product code or uncoded product is already in your inventory.');
    if (error) throw error;
  }

  async adjust(item: StockItem, amount: string, direction: 1 | -1) {
    const quantity = stockQuantity.parse(amount);
    if (quantity === 0) throw new Error('Enter a quantity greater than zero.');
    const { error } = await this.client.rpc('adjust_stock', {
      p_item: item.id, p_revision: item.stock_revision, p_delta: quantity * direction
    });
    if (error) throw error;
  }
}
