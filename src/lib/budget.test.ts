import { describe, expect, it } from 'vitest';
import { DEFAULT_CATEGORIES } from '../db/defaults';
import type { Budget, Transaction } from '../db/types';
import { budgetStatus, carriedOver, perDayCents, summarizeMonth, upcomingExpenses } from './budget';

const tx = (categoryId: string, amountCents: number, type: Transaction['type'] = 'expense'): Transaction => ({
  id: `${categoryId}-${amountCents}`, date: '2026-12-10', amountCents, type, categoryId, createdAt: 0, updatedAt: 0,
});
const budget = (categoryId: string, plannedCents: number): Budget => ({
  id: `2026-12:${categoryId}`, month: '2026-12', categoryId, plannedCents,
});

describe('budgetStatus', () => {
  it.each([
    [0, 10000, 'ok'],
    [7999, 10000, 'ok'],
    [8000, 10000, 'warning'],
    [10000, 10000, 'warning'],
    [10001, 10000, 'over'],
    [500, 0, 'none'],
  ] as const)('%i sur %i donne %s', (spent, planned, status) => expect(budgetStatus(spent, planned)).toBe(status));
});

describe('summarizeMonth', () => {
  it('calcule le reste par catégorie et au total', () => {
    const s = summarizeMonth(
      DEFAULT_CATEGORIES,
      [budget('cat-courses', 40000), budget('cat-transport', 10000)],
      [tx('cat-courses', 12050), tx('cat-courses', 3000), tx('cat-transport', 11000), tx('cat-salaire', 200000, 'income')],
    );
    expect(s.lines.map((l) => [l.category.id, l.remainingCents, l.status])).toEqual([
      ['cat-courses', 24950, 'ok'],
      ['cat-transport', -1000, 'over'],
    ]);
    expect(s).toMatchObject({ plannedCents: 50000, spentCents: 26050, remainingCents: 23950, incomeCents: 200000 });
  });

  it('compte les dépenses hors budget dans le total', () => {
    const s = summarizeMonth(DEFAULT_CATEGORIES, [budget('cat-courses', 10000)], [tx('cat-loisirs', 2500)]);
    expect(s.remainingCents).toBe(7500);
    expect(s.lines.find((l) => l.category.id === 'cat-loisirs')?.status).toBe('none');
  });

  it('reste à zéro sans aucune donnée', () => {
    expect(summarizeMonth(DEFAULT_CATEGORIES, [], [])).toMatchObject({ remainingCents: 0, status: 'none', lines: [] });
  });
});

it('répartit le reste sur les jours restants', () => {
  expect(perDayCents(10000, 22, 31)).toBe(1000);
  expect(perDayCents(10000, 31, 31)).toBe(10000);
  expect(perDayCents(-5, 1, 31)).toBe(0);
});

describe('report d’un mois sur l’autre', () => {
  const courses = { ...DEFAULT_CATEGORIES.find((c) => c.id === 'cat-courses')!, rolloverFrom: '2026-10' };
  const b = (month: string, plannedCents: number): Budget => ({ id: month, month, categoryId: 'cat-courses', plannedCents });
  const t = (date: string, amountCents: number): Transaction => ({ ...tx('cat-courses', amountCents), id: date, date });

  it('cumule les restes et les dépassements de proche en proche', () => {
    const budgets = [b('2026-10', 10000), b('2026-11', 10000)];
    const spent = [t('2026-10-05', 7000), t('2026-11-05', 15000)];
    expect(carriedOver('2026-11', [courses], budgets, spent).get('cat-courses')).toBe(3000);
    expect(carriedOver('2026-12', [courses], budgets, spent).get('cat-courses')).toBe(-2000);
  });

  it('ne touche ni aux mois d’avant l’activation, ni aux catégories sans report', () => {
    expect(carriedOver('2026-10', [courses], [b('2026-09', 5000)], []).size).toBe(0);
    expect(carriedOver('2026-12', DEFAULT_CATEGORIES, [b('2026-11', 5000)], []).size).toBe(0);
  });

  it('repart de zéro après un mois sans budget', () => {
    expect(carriedOver('2026-12', [courses], [b('2026-10', 5000)], []).size).toBe(0);
  });

  it('entre dans le reste, et passe au rouge si le report mange tout le budget', () => {
    const now = [budget('cat-courses', 5000)];
    expect(summarizeMonth([courses], now, [], new Map([['cat-courses', 2000]]))).toMatchObject({ plannedCents: 5000, availableCents: 7000, remainingCents: 7000, status: 'ok' });
    const s = summarizeMonth([courses], now, [], new Map([['cat-courses', -6000]]));
    expect(s).toMatchObject({ remainingCents: -1000, status: 'over' });
    expect(s.lines[0]?.status).toBe('over');
    expect(summarizeMonth([courses], [], [], new Map([['cat-courses', 2000]])).remainingCents).toBe(0);
  });
});

it('additionne les paiements à venir du mois', () => {
  expect(upcomingExpenses([{ ...tx('cat-courses', 100), date: '2026-12-22' }, { ...tx('cat-logement', 700), date: '2026-12-28' }, { ...tx('cat-salaire', 900, 'income'), date: '2026-12-30' }], '2026-12-22')).toBe(700);
});
