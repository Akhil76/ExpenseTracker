import { FilterPeriod, Transaction } from '../types/expense';

export function parseTxDate(dateStr: string): Date {
  const parsed = new Date(dateStr);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

export function filterTransactionsByPeriod(
  transactions: Transaction[],
  filter: FilterPeriod
): Transaction[] {
  const now = new Date();
  return transactions.filter((tx) => {
    const d = parseTxDate(tx.date);
    if (filter === 'Daily') {
      return (
        d.getFullYear() === now.getFullYear() &&
        d.getMonth() === now.getMonth() &&
        d.getDate() === now.getDate()
      );
    }
    if (filter === 'Monthly') {
      return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
    }
    return d.getFullYear() === now.getFullYear();
  });
}