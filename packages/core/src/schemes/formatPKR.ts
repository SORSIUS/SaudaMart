const format = new Intl.NumberFormat('en-PK', { style: 'currency', currency: 'PKR', minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function formatPKR(amount: number) {
  return format.format(amount);
}
