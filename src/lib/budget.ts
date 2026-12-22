import type { Budget, Category, Transaction } from '../db/types';
import { shiftMonth } from './dates';

export type BudgetStatus = 'ok' | 'warning' | 'over' | 'none';

/** Comparaison en entiers : exactement 80 % est orange, exactement 100 % aussi. */
export function budgetStatus(spentCents: number, plannedCents: number): BudgetStatus {
  if (plannedCents <= 0) return 'none';
  return statusOf(spentCents, plannedCents);
}

/** Avec un report négatif, le disponible peut être nul ou négatif alors qu'un budget existe. */
function statusOf(spentCents: number, plannedCents: number): BudgetStatus {
  if (spentCents > plannedCents) return 'over';
  return spentCents * 100 >= plannedCents * 80 ? 'warning' : 'ok';
}

export interface CategoryLine {
  category: Category;
  plannedCents: number;
  /** Reste (ou dépassement, négatif) du mois précédent. */
  carriedCents: number;
  /** Prévu + report. */
  availableCents: number;
  spentCents: number;
  remainingCents: number;
  status: BudgetStatus;
}

export interface MonthSummary {
  plannedCents: number;
  carriedCents: number;
  availableCents: number;
  spentCents: number;
  incomeCents: number;
  remainingCents: number;
  status: BudgetStatus;
  /** Catégories avec un budget ou des dépenses ce mois-ci, dans l'ordre choisi. */
  lines: CategoryLine[];
}

/** `budgets` et `transactions` doivent déjà être ceux du mois. */
export function summarizeMonth(categories: Category[], budgets: Budget[], transactions: Transaction[], carried: Map<string, number> = new Map()): MonthSummary {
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
      const c = p > 0 ? (carried.get(category.id) ?? 0) : 0;
      const available = p + c;
      const status = p > 0 ? statusOf(s, available) : 'none';
      return { category, plannedCents: p, carriedCents: c, availableCents: available, spentCents: s, remainingCents: available - s, status };
    })
    .filter((l) => l.plannedCents > 0 || l.spentCents > 0)
    .sort((a, b) => a.category.order - b.category.order);

  const plannedCents = lines.reduce((sum, l) => sum + l.plannedCents, 0);
  const carriedCents = lines.reduce((sum, l) => sum + l.carriedCents, 0);
  const availableCents = plannedCents + carriedCents;
  return {
    plannedCents,
    carriedCents,
    availableCents,
    spentCents,
    incomeCents,
    remainingCents: availableCents - spentCents,
    status: plannedCents > 0 ? statusOf(spentCents, availableCents) : 'none',
    lines,
  };
}

/**
 * Report à appliquer à `month` pour chaque catégorie concernée, calculé de proche en proche
 * depuis `rolloverFrom`. Un mois sans budget remet le report à zéro.
 */
export function carriedOver(month: string, categories: Category[], pastBudgets: Budget[], pastTransactions: Transaction[]): Map<string, number> {
  const planned = new Map(pastBudgets.map((b) => [`${b.month}|${b.categoryId}`, b.plannedCents]));
  const spent = new Map<string, number>();
  for (const t of pastTransactions) {
    if (t.type !== 'expense') continue;
    const key = `${t.date.slice(0, 7)}|${t.categoryId}`;
    spent.set(key, (spent.get(key) ?? 0) + t.amountCents);
  }
  const result = new Map<string, number>();
  for (const c of categories) {
    if (!c.rolloverFrom || c.rolloverFrom >= month) continue;
    let carry = 0;
    for (let m = c.rolloverFrom; m < month; m = shiftMonth(m, 1)) {
      const p = planned.get(`${m}|${c.id}`) ?? 0;
      carry = p > 0 ? p + carry - (spent.get(`${m}|${c.id}`) ?? 0) : 0;
    }
    if (carry !== 0) result.set(c.id, carry);
  }
  return result;
}

/** Dépenses déjà datées après aujourd'hui : elles sont comptées dans le reste, donc dans le montant par jour. */
export const upcomingExpenses = (transactions: Transaction[], today: string) =>
  transactions.reduce((sum, t) => (t.type === 'expense' && t.date > today ? sum + t.amountCents : sum), 0);

/** Ce qu'on peut dépenser par jour jusqu'à la fin du mois, aujourd'hui compris. */
export function perDayCents(remainingCents: number, dayOfMonth: number, daysInMonth: number): number {
  const daysLeft = daysInMonth - dayOfMonth + 1;
  return remainingCents <= 0 || daysLeft <= 0 ? 0 : Math.floor(remainingCents / daysLeft);
}
