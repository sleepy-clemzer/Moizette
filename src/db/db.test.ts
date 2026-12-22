import Dexie from 'dexie';
import { beforeEach, describe, expect, it } from 'vitest';
import { BudgetDB, db, V1_STORES } from './db';
import { DEFAULT_CATEGORIES } from './defaults';
import { addTransaction, budgetsOfMonth, contribute, copyBudget, deleteGoal, deleteRecurring, deleteTransaction, finishOnboarding, generateRecurring, replaceBudgets, saveGoal, saveRecurring, setBudget, setRollover } from './repo';
import type { Goal, Recurring, Transaction } from './types';

const rent: Recurring = { id: 'r1', label: 'Loyer', amountCents: 75000, type: 'expense', categoryId: 'cat-logement', dayOfMonth: 5, active: true };

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

describe('migration v1 vers v2', () => {
  it('garde toutes les données et ne régénère pas les récurrences déjà créées', async () => {
    const name = `migration-${Math.random()}`;
    const old = new Dexie(name);
    old.version(1).stores(V1_STORES);
    const tx: Transaction = { id: 't1', date: '2026-12-05', amountCents: 75000, type: 'expense', categoryId: 'cat-logement', recurringId: 'r1', createdAt: 1, updatedAt: 1 };
    const manual: Transaction = { id: 't2', date: '2026-12-06', amountCents: 500, type: 'expense', categoryId: 'cat-courses', note: 'Pain', createdAt: 2, updatedAt: 2 };
    await old.table('categories').bulkAdd(DEFAULT_CATEGORIES);
    await old.table('transactions').bulkAdd([tx, manual]);
    await old.table('recurrings').add(rent);
    await old.table('budgets').add({ id: 'b', month: '2026-12', categoryId: 'cat-courses', plannedCents: 100 });
    await old.table('meta').add({ key: 'onboardingDone', value: true });
    old.close();

    const upgraded = new BudgetDB(name);
    expect(await upgraded.transactions.toArray()).toEqual([tx, manual]);
    expect(await upgraded.categories.count()).toBe(DEFAULT_CATEGORIES.length);
    expect(await upgraded.recurrings.toArray()).toEqual([rent]);
    expect(await upgraded.budgets.count()).toBe(1);
    expect(await upgraded.meta.get('onboardingDone')).toEqual({ key: 'onboardingDone', value: true });
    expect(await upgraded.recurringRuns.toArray()).toEqual([{ id: 'r1:2026-12', recurringId: 'r1', month: '2026-12' }]);
    upgraded.close();
  });
});

it('migration v2 vers v3 : tout est gardé, les objectifs fonctionnent', async () => {
  const name = `migration-${Math.random()}`;
  const old = new Dexie(name);
  old.version(1).stores(V1_STORES);
  old.version(2).stores({ recurringRuns: 'id, recurringId' });
  const tx: Transaction = { id: 't1', date: '2026-12-05', amountCents: 100, type: 'expense', categoryId: 'cat-courses', createdAt: 1, updatedAt: 1 };
  await old.table('transactions').add(tx);
  await old.table('categories').bulkAdd(DEFAULT_CATEGORIES);
  await old.table('recurrings').add(rent);
  await old.table('recurringRuns').add({ id: 'r1:2026-12', recurringId: 'r1', month: '2026-12' });
  await old.table('budgets').add({ id: 'b', month: '2026-12', categoryId: 'cat-courses', plannedCents: 100 });
  await old.table('meta').add({ key: 'onboardingDone', value: true });
  old.close();

  const upgraded = new BudgetDB(name);
  expect(await upgraded.transactions.toArray()).toEqual([tx]);
  expect(await upgraded.categories.count()).toBe(DEFAULT_CATEGORIES.length);
  expect(await upgraded.recurrings.count()).toBe(1);
  expect(await upgraded.recurringRuns.count()).toBe(1);
  expect(await upgraded.budgets.count()).toBe(1);
  expect(await upgraded.meta.count()).toBe(1);
  expect(await upgraded.goals.count()).toBe(0);
  expect(await upgraded.transactions.where('goalId').equals('x').count()).toBe(0);
  upgraded.close();
});

describe('objectifs', () => {
  const goal: Goal = { id: 'g1', name: 'Vacances', icon: '🏖️', targetCents: 100000, initialCents: 0, createdAt: 1 };
  it('un versement est une dépense d’épargne ; supprimer l’objectif garde l’historique', async () => {
    await finishOnboarding(new Set(['cat-courses']));
    await saveGoal(goal);
    await contribute(goal, 5000, '2026-12-22');
    expect(await db.transactions.toArray()).toMatchObject([{ type: 'expense', categoryId: 'cat-epargne', amountCents: 5000, goalId: 'g1', note: 'Vacances' }]);
    await deleteGoal('g1');
    const [left] = await db.transactions.toArray();
    expect(left?.goalId).toBeUndefined();
    expect(await db.goals.count()).toBe(0);
  });
});

it('le report garde son mois de départ quand on modifie la sélection', async () => {
  await finishOnboarding(new Set(['cat-courses']));
  await setRollover(new Set(['cat-courses']), '2026-10');
  await setRollover(new Set(['cat-courses', 'cat-loisirs']), '2026-12');
  expect((await db.categories.get('cat-courses'))?.rolloverFrom).toBe('2026-10');
  expect((await db.categories.get('cat-loisirs'))?.rolloverFrom).toBe('2026-12');
  await setRollover(new Set(), '2026-12');
  expect((await db.categories.get('cat-courses'))?.rolloverFrom).toBeUndefined();
});

describe('récurrences', () => {
  it('crée l’opération du mois une seule fois, même en parallèle', async () => {
    await saveRecurring(rent);
    const counts = await Promise.all([generateRecurring('2026-12'), generateRecurring('2026-12'), generateRecurring('2026-12')]);
    expect(counts.reduce((a, b) => a + b)).toBe(1);
    expect(await generateRecurring('2026-12')).toBe(0);
    expect(await db.transactions.toArray()).toMatchObject([{ date: '2026-12-05', amountCents: 75000, note: 'Loyer', recurringId: 'r1' }]);
    expect(await generateRecurring('2027-01')).toBe(1);
  });

  it('ne recrée pas une opération supprimée', async () => {
    await saveRecurring(rent);
    await generateRecurring('2026-12');
    await deleteTransaction('rec:r1:2026-12');
    expect(await generateRecurring('2026-12')).toBe(0);
    expect(await db.transactions.count()).toBe(0);
  });

  it('respecte la pause et le mois à sauter', async () => {
    await saveRecurring({ ...rent, active: false });
    expect(await generateRecurring('2026-12')).toBe(0);
    await saveRecurring({ ...rent, id: 'r2' }, '2026-12');
    expect(await generateRecurring('2026-12')).toBe(0);
    expect(await generateRecurring('2027-01')).toBe(1);
  });

  it('garde l’historique après suppression', async () => {
    await saveRecurring(rent);
    await generateRecurring('2026-12');
    await deleteRecurring('r1');
    expect(await db.transactions.count()).toBe(1);
    expect(await generateRecurring('2027-01')).toBe(0);
  });
});

describe('budgets', () => {
  it('copie le mois précédent et permet de revenir en arrière', async () => {
    await setBudget('2026-11', 'cat-courses', 40000);
    await setBudget('2026-12', 'cat-loisirs', 5000);
    const previous = await copyBudget('2026-11', '2026-12');
    expect(await budgetsOfMonth('2026-12')).toEqual([{ id: '2026-12:cat-courses', month: '2026-12', categoryId: 'cat-courses', plannedCents: 40000 }]);
    await replaceBudgets('2026-12', previous);
    expect((await budgetsOfMonth('2026-12')).map((b) => b.categoryId)).toEqual(['cat-loisirs']);
    expect(await budgetsOfMonth('2026-11')).toHaveLength(1);
  });

  it('un montant à zéro retire le budget', async () => {
    await setBudget('2026-12', 'cat-courses', 100);
    await setBudget('2026-12', 'cat-courses', 0);
    expect(await budgetsOfMonth('2026-12')).toEqual([]);
  });
});

it('l’onboarding archive les catégories non retenues', async () => {
  await finishOnboarding(new Set(['cat-courses']));
  expect((await db.categories.filter((c) => !c.archived).toArray()).map((c) => c.id)).toEqual(['cat-courses']);
  expect(await db.categories.count()).toBe(DEFAULT_CATEGORIES.length);
});

it('enregistre une opération aussitôt', async () => {
  const t = await addTransaction({ date: '2026-12-22', amountCents: 1250, type: 'expense', categoryId: 'cat-courses' });
  expect(await db.transactions.get(t.id)).toEqual(t);
});
