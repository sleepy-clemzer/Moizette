import type { Category, Transaction } from '../../db/types';
import { shiftMonth } from '../../lib/dates';

export interface Slice {
  id: string;
  name: string;
  icon: string;
  color: string;
  cents: number;
}

/** Au-delà de sept parts, un camembert devient illisible : les plus petites sont regroupées. */
const MAX_SLICES = 7;

export function expensesByCategory(transactions: Transaction[], categories: Category[]): Slice[] {
  const totals = new Map<string, number>();
  for (const t of transactions) if (t.type === 'expense') totals.set(t.categoryId, (totals.get(t.categoryId) ?? 0) + t.amountCents);
  const byId = new Map(categories.map((c) => [c.id, c]));
  return [...totals]
    .map(([id, cents]) => {
      const c = byId.get(id);
      return { id, cents, name: c?.name ?? 'Sans catégorie', icon: c?.icon ?? '❔', color: c?.color ?? '#7a809c' };
    })
    .sort((a, b) => b.cents - a.cents);
}

export function pieSlices(all: Slice[]): Slice[] {
  if (all.length <= MAX_SLICES) return all;
  const rest = all.slice(MAX_SLICES - 1);
  return [
    ...all.slice(0, MAX_SLICES - 1),
    { id: 'autres', name: `${rest.length} autres`, icon: '', color: '#7a809c', cents: rest.reduce((s, x) => s + x.cents, 0) },
  ];
}

/** Total des dépenses et des revenus pour chacun des `count` mois finissant à `month`. */
export function monthlyTotals(transactions: Transaction[], month: string, count = 6) {
  const months = Array.from({ length: count }, (_, i) => ({ month: shiftMonth(month, i - count + 1), expense: 0, income: 0 }));
  const byMonth = new Map(months.map((m) => [m.month, m]));
  for (const t of transactions) {
    const m = byMonth.get(t.date.slice(0, 7));
    if (m) m[t.type] += t.amountCents;
  }
  return months;
}
