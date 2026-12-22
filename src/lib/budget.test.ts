import { describe, expect, it } from 'vitest';
import { DEFAULT_CATEGORIES } from '../db/defaults';
import type { Budget, Transaction } from '../db/types';
import { budgetStatus, perDayCents, summarizeMonth } from './budget';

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
