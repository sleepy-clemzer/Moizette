import type { Budget, Category, Transaction } from '../db/types';

export type BudgetStatus = 'ok' | 'warning' | 'over' | 'none';

/** Comparaison en entiers : exactement 80 % est orange, exactement 100 % aussi. */
export function budgetStatus(spentCents: number, plannedCents: number): BudgetStatus {
  if (plannedCents <= 0) return 'none';
  if (spentCents > plannedCents) return 'over';
  return spentCents * 100 >= plannedCents * 80 ? 'warning' : 'ok';
}

export interface CategoryLine {
  category: Category;
  plannedCents: number;
  spentCents: number;
  remainingCents: number;
  status: BudgetStatus;
}

export interface MonthSummary {
  plannedCents: number;
  spentCents: number;
  incomeCents: number;
  remainingCents: number;
  status: BudgetStatus;
  /** Catégories avec un budget ou des dépenses ce mois-ci, dans l'ordre choisi. */
  lines: CategoryLine[];
}

/** `budgets` et `transactions` doivent déjà être ceux du mois. */
export function summarizeMonth(categories: Category[], budgets: Budget[], transactions: Transaction[]): MonthSummary {
  const planned = new Map(budgets.map((b) => [b.categoryId, b.plannedCents]));
  const spent = new Map<string, number>();
  let spentCents = 0;
  let incomeCents = 0;
  for (const t of transactions) {
    if (t.type === 'income') {
      incomeCents += t.amountCents;
      continue;
    }
    spentCents += t.amountCents;
    spent.set(t.categoryId, (spent.get(t.categoryId) ?? 0) + t.amountCents);
  }

  const lines = categories
    .filter((c) => c.type === 'expense')
    .map((category): CategoryLine => {
      const p = planned.get(category.id) ?? 0;
      const s = spent.get(category.id) ?? 0;
      return { category, plannedCents: p, spentCents: s, remainingCents: p - s, status: budgetStatus(s, p) };
    })
    .filter((l) => l.plannedCents > 0 || l.spentCents > 0)
    .sort((a, b) => a.category.order - b.category.order);

  const plannedCents = lines.reduce((sum, l) => sum + l.plannedCents, 0);
  return {
    plannedCents,
    spentCents,
    incomeCents,
    remainingCents: plannedCents - spentCents,
    status: budgetStatus(spentCents, plannedCents),
    lines,
  };
}

/** Ce qu'on peut dépenser par jour jusqu'à la fin du mois, aujourd'hui compris. */
export function perDayCents(remainingCents: number, dayOfMonth: number, daysInMonth: number): number {
  const daysLeft = daysInMonth - dayOfMonth + 1;
  return remainingCents <= 0 || daysLeft <= 0 ? 0 : Math.floor(remainingCents / daysLeft);
}
