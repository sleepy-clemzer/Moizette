import type { Category, Transaction } from '../../db/types';
import { normalize } from '../../lib/utils';

export interface DayGroup {
  day: string;
  items: Transaction[];
  /** Revenus moins dépenses du jour. */
  netCents: number;
}

/** Recherche dans la note, le nom de catégorie et le montant (« 12,50 »). */
export function filterTransactions(transactions: Transaction[], categories: Map<string, Category>, query: string, categoryId: string): Transaction[] {
  const words = normalize(query).split(' ').filter(Boolean);
  return transactions.filter((t) => {
    if (categoryId && t.categoryId !== categoryId) return false;
    if (words.length === 0) return true;
    const amount = (t.amountCents / 100).toFixed(2);
    const text = normalize(`${t.note ?? ''} ${categories.get(t.categoryId)?.name ?? ''} ${amount} ${amount.replace('.', ',')}`);
    return words.every((w) => text.includes(w));
  });
}

/** Du plus récent au plus ancien ; dans une journée, la dernière saisie d'abord. */
export function groupByDay(transactions: Transaction[]): DayGroup[] {
  const groups = new Map<string, DayGroup>();
  const sorted = [...transactions].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  for (const t of sorted) {
    let group = groups.get(t.date);
    if (!group) groups.set(t.date, (group = { day: t.date, items: [], netCents: 0 }));
    group.items.push(t);
    group.netCents += t.type === 'income' ? t.amountCents : -t.amountCents;
  }
  return [...groups.values()];
}

/** Premières journées, jamais coupées, jusqu'à atteindre `limit` opérations. */
export function takeDays(groups: DayGroup[], limit: number): DayGroup[] {
  let count = 0;
  return groups.filter((g) => {
    const keep = count < limit;
    count += g.items.length;
    return keep;
  });
}
