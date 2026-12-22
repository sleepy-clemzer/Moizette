import type { Category, Transaction } from '../db/types';
import { daysInMonth, shiftMonth } from './dates';
import type { MonthSummary } from './budget';

export interface CategoryChange {
  category: Category;
  cents: number;
  deltaCents: number;
}

export interface MonthReview {
  spentCents: number;
  incomeCents: number;
  /** Null s'il n'y a rien à comparer. */
  previousSpentCents: number | null;
  /** Mois en cours : dernier jour pris en compte dans les deux mois. */
  untilDay: number | null;
  biggest: Transaction[];
  increases: CategoryChange[];
  decreases: CategoryChange[];
  keptBudgets: number;
  totalBudgets: number;
}

/**
 * Compare un mois au précédent. Pour le mois en cours, on s'arrête au même jour
 * dans les deux mois : sinon le mois précédent, complet, paraîtrait toujours plus cher.
 */
export function reviewMonth(
  month: string,
  today: string,
  current: Transaction[],
  previous: Transaction[],
  categories: Category[],
  summary: MonthSummary,
): MonthReview {
  const ongoing = today.startsWith(month);
  const untilDay = ongoing ? Number(today.slice(8)) : null;
  // Le dernier jour du mois en cours correspond à tout le mois précédent, même plus long.
  const wholePrevious = untilDay === null || untilDay >= daysInMonth(month);
  const limitDay = Math.min(untilDay ?? 31, daysInMonth(shiftMonth(month, -1)));
  const now = current.filter((t) => !ongoing || t.date <= today);
  const before = previous.filter((t) => wholePrevious || Number(t.date.slice(8)) <= limitDay);
  const sum = (list: Transaction[], type: Transaction['type']) => list.reduce((s, t) => (t.type === type ? s + t.amountCents : s), 0);
  const perCategory = (list: Transaction[]) => {
    const totals = new Map<string, number>();
    for (const t of list) if (t.type === 'expense') totals.set(t.categoryId, (totals.get(t.categoryId) ?? 0) + t.amountCents);
    return totals;
  };
  const a = perCategory(now);
  const b = perCategory(before);
  const hasPrevious = previous.some((t) => t.type === 'expense');
  const changes = hasPrevious
    ? categories
        .filter((c) => a.has(c.id) || b.has(c.id))
        .map((category) => ({ category, cents: a.get(category.id) ?? 0, deltaCents: (a.get(category.id) ?? 0) - (b.get(category.id) ?? 0) }))
    : [];
  const budgeted = summary.lines.filter((l) => l.plannedCents > 0);

  return {
    spentCents: sum(now, 'expense'),
    incomeCents: sum(now, 'income'),
    previousSpentCents: hasPrevious ? sum(before, 'expense') : null,
    untilDay,
    // Loyer et abonnements reviennent chaque mois : ils cacheraient les dépenses qui apprennent quelque chose.
    biggest: now
      .filter((t) => t.type === 'expense' && !t.recurringId && !t.goalId)
      .sort((x, y) => y.amountCents - x.amountCents || y.date.localeCompare(x.date))
      .slice(0, 5),
    increases: changes.filter((c) => c.deltaCents > 0).sort((x, y) => y.deltaCents - x.deltaCents).slice(0, 3),
    decreases: changes.filter((c) => c.deltaCents < 0).sort((x, y) => x.deltaCents - y.deltaCents).slice(0, 3),
    keptBudgets: budgeted.filter((l) => l.status !== 'over').length,
    totalBudgets: budgeted.length,
  };
}
