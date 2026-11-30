const format = new Intl.NumberFormat('en-PK', { style: 'currency', currency: 'PKR' });

export function formatPKR(amount: number) {
  return format.format(amount);
}
