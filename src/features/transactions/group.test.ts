import { expect, it } from 'vitest';
import { DEFAULT_CATEGORIES } from '../../db/defaults';
import type { Transaction } from '../../db/types';
import { filterTransactions, groupByDay, takeDays } from './group';
import { expensesByCategory, monthlyTotals, pieSlices } from '../stats/stats';

const tx = (id: string, date: string, amountCents: number, categoryId = 'cat-courses', note?: string, type: Transaction['type'] = 'expense'): Transaction => ({
  id, date, amountCents, type, categoryId, note, createdAt: Number(id), updatedAt: 0,
});
const list = [tx('1', '2026-12-20', 1250, 'cat-courses', 'Marché'), tx('2', '2026-12-22', 900), tx('3', '2026-12-20', 5000, 'cat-salaire', undefined, 'income'), tx('4', '2026-11-02', 300, 'cat-sante')];
const byId = new Map(DEFAULT_CATEGORIES.map((c) => [c.id, c]));

it('groupe par jour, du plus récent au plus ancien', () => {
  const groups = groupByDay(list);
  expect(groups.map((g) => [g.day, g.items.map((t) => t.id), g.netCents])).toEqual([
    ['2026-12-22', ['2'], -900],
    ['2026-12-20', ['3', '1'], 3750],
    ['2026-11-02', ['4'], -300],
  ]);
  expect(takeDays(groups, 2).map((g) => g.day)).toEqual(['2026-12-22', '2026-12-20']);
});

it('cherche sans accents, dans la note, la catégorie et le montant', () => {
  const ids = (q: string, c = '') => filterTransactions(list, byId, q, c).map((t) => t.id);
  expect(ids('marche')).toEqual(['1']);
  expect(ids('sante')).toEqual(['4']);
  expect(ids('12,50')).toEqual(['1']);
  expect(ids('', 'cat-courses')).toEqual(['1', '2']);
  expect(ids('zzz')).toEqual([]);
});

it('prépare les statistiques', () => {
  expect(expensesByCategory(list, DEFAULT_CATEGORIES).map((s) => [s.id, s.cents])).toEqual([['cat-courses', 2150], ['cat-sante', 300]]);
  expect(monthlyTotals(list, '2026-12').slice(-2)).toEqual([{ month: '2026-11', expense: 300, income: 0 }, { month: '2026-12', expense: 2150, income: 5000 }]);
  const many = Array.from({ length: 9 }, (_, i) => ({ id: String(i), name: '', icon: '', color: '', cents: 10 }));
  expect(pieSlices(many)).toHaveLength(7);
  expect(pieSlices(many).at(-1)).toMatchObject({ name: '3 autres', cents: 30 });
});
