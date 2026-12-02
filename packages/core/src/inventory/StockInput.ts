import { z } from 'zod';
import type { StockItem } from './InventoryRepository.ts';

export const stockQuantity = z.string().trim()
  .regex(/^\d{1,10}$/, 'Enter a whole number for quantity.')
  .transform(Number)
  .pipe(z.number().max(1_000_000_000, 'Quantity cannot exceed 1,000,000,000.'));

const productDetails = z.object({
  name: z.string().trim().min(1, 'Enter a product name.').max(100),
  code: z.string().trim().max(50).transform(value => value || null),
  unit_price: z.string().trim()
    .regex(/^\d{1,10}(\.\d{1,2})?$/, 'Enter a PKR price with up to two decimal places.')
    .transform(Number),
  low_stock: stockQuantity
});

export const newStockItem = productDetails.extend({
  unit: z.string().trim().min(1, 'Enter a unit such as pieces or cartons.').max(24),
  quantity: stockQuantity
});

export { productDetails };
export type StockFormValues = z.input<typeof newStockItem>;

export const stockFormFields = [
  { key: 'name', label: 'Product name', inputMode: 'text', maxLength: 100 },
  { key: 'code', label: 'Product code (optional)', inputMode: 'text', maxLength: 50 },
  { key: 'unit_price', label: 'Unit price (PKR)', inputMode: 'decimal', maxLength: 13 },
  { key: 'low_stock', label: 'Low-stock threshold', inputMode: 'numeric', maxLength: 10 },
  { key: 'unit', label: 'Unit (e.g. cartons)', inputMode: 'text', maxLength: 24 },
  { key: 'quantity', label: 'Opening stock', inputMode: 'numeric', maxLength: 10 }
] as const;

export function stockFormValues(item?: StockItem): StockFormValues {
  return {
    name: item?.name ?? '', code: item?.code ?? '', unit_price: item?.unit_price.toFixed(2) ?? '',
    low_stock: String(item?.low_stock ?? 0), unit: item?.unit ?? '', quantity: String(item?.quantity ?? 0)
  };
}
