import type { Goal, Transaction } from '../db/types';
import { monthsBetween } from './dates';

export interface GoalProgress {
  savedCents: number;
  remainingCents: number;
  /** À mettre de côté chaque mois, mois en cours compris. Absent sans échéance ou une fois l'objectif atteint. */
  monthlyCents: number | null;
  /** Ce qui manque encore ce mois-ci pour tenir le rythme. */
  thisMonthCents: number;
  late: boolean;
}

/** `transactions` : celles de l'objectif. Un revenu rattaché à l'objectif compte comme un retrait. */
export function goalProgress(goal: Goal, transactions: Transaction[], month: string): GoalProgress {
  let before = goal.initialCents;
  let during = 0;
  for (const t of transactions) {
    const amount = t.type === 'expense' ? t.amountCents : -t.amountCents;
    if (t.date.slice(0, 7) < month) before += amount;
    else during += amount;
  }
  const savedCents = before + during;
  const remainingCents = Math.max(0, goal.targetCents - savedCents);
  if (remainingCents === 0 || !goal.targetMonth) return { savedCents, remainingCents, monthlyCents: null, thisMonthCents: 0, late: false };

  const months = monthsBetween(month, goal.targetMonth) + 1;
  if (months <= 0) return { savedCents, remainingCents, monthlyCents: null, thisMonthCents: remainingCents, late: true };
  // Calculé sur ce qui était de côté au début du mois : le rythme ne bouge pas à chaque versement.
  const monthlyCents = Math.ceil((goal.targetCents - before) / months);
  return { savedCents, remainingCents, monthlyCents, thisMonthCents: Math.min(remainingCents, Math.max(0, monthlyCents - during)), late: false };
}
