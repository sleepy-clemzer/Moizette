import { describe, expect, it } from 'vitest';
import { DEFAULT_CATEGORIES } from '../db/defaults';
import type { Goal, Transaction } from '../db/types';
import { summarizeMonth } from './budget';
import { goalProgress } from './goals';
import { reviewMonth } from './review';

let n = 0;
const tx = (date: string, amountCents: number, more: Partial<Transaction> = {}): Transaction => ({ id: String(n++), date, amountCents, type: 'expense', categoryId: 'cat-courses', createdAt: 0, updatedAt: 0, ...more });

describe('objectif d’épargne', () => {
  const goal: Goal = { id: 'g', name: 'Vacances', icon: '', targetCents: 100000, initialCents: 10000, targetMonth: '2027-02', createdAt: 0 };

  it('répartit ce qui manque sur les mois restants, mois en cours compris', () => {
    expect(goalProgress(goal, [], '2026-12')).toMatchObject({ savedCents: 10000, remainingCents: 90000, monthlyCents: 30000, thisMonthCents: 30000 });
  });
  it('garde le même rythme après un versement du mois', () => {
    expect(goalProgress(goal, [tx('2026-12-03', 20000)], '2026-12')).toMatchObject({ savedCents: 30000, monthlyCents: 30000, thisMonthCents: 10000 });
    expect(goalProgress(goal, [tx('2026-12-03', 40000)], '2026-12')).toMatchObject({ thisMonthCents: 0 });
  });
  it('arrondit au centime supérieur et compte les retraits', () => {
    expect(goalProgress({ ...goal, targetCents: 10001, initialCents: 0 }, [], '2026-12').monthlyCents).toBe(3334);
    expect(goalProgress(goal, [tx('2026-11-03', 5000, { type: 'income' })], '2026-12').savedCents).toBe(5000);
  });
  it('gère l’objectif atteint, en retard ou sans date', () => {
    expect(goalProgress(goal, [tx('2026-11-01', 95000)], '2026-12')).toMatchObject({ remainingCents: 0, monthlyCents: null, late: false });
    expect(goalProgress(goal, [], '2027-03')).toMatchObject({ late: true, monthlyCents: null, thisMonthCents: 90000 });
    expect(goalProgress({ ...goal, targetMonth: undefined }, [], '2026-12')).toMatchObject({ late: false, monthlyCents: null });
  });
});

describe('bilan du mois', () => {
  const run = (month: string, today: string, now: Transaction[], before: Transaction[]) =>
    reviewMonth(month, today, now, before, DEFAULT_CATEGORIES, summarizeMonth(DEFAULT_CATEGORIES, [], now));
  const november = [tx('2026-11-05', 1000), tx('2026-11-28', 9000), tx('2026-11-06', 500, { categoryId: 'cat-loisirs' })];

  it('compare un mois terminé au précédent, en entier', () => {
    const r = run('2026-12', '2027-01-03', [tx('2026-12-30', 12000)], november);
    expect(r).toMatchObject({ spentCents: 12000, previousSpentCents: 10500, untilDay: null });
    expect(r.increases.map((c) => [c.category.id, c.deltaCents])).toEqual([['cat-courses', 2000]]);
    expect(r.decreases.map((c) => [c.category.id, c.deltaCents])).toEqual([['cat-loisirs', -500]]);
  });
  it('compare le mois en cours au même jour, sans les opérations à venir', () => {
    expect(run('2026-12', '2026-12-22', [tx('2026-12-10', 700), tx('2026-12-28', 5000)], november)).toMatchObject({ spentCents: 700, previousSpentCents: 1500, untilDay: 22 });
  });
  it('le dernier jour d’un mois court couvre tout le mois précédent', () => {
    expect(run('2027-02', '2027-02-28', [], [tx('2027-01-31', 100)]).previousSpentCents).toBe(100);
  });
  it('écarte récurrences et épargne des plus grosses dépenses', () => {
    const r = run('2026-12', '2026-12-31', [tx('2026-12-01', 75000, { recurringId: 'r' }), tx('2026-12-02', 9000, { goalId: 'g' }), tx('2026-12-03', 50), tx('2026-12-04', 80)], []);
    expect(r.biggest.map((t) => t.amountCents)).toEqual([80, 50]);
    expect(r.previousSpentCents).toBeNull();
  });
});
