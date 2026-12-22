import { currentMonth } from '../lib/dates';
import { uuid } from '../lib/utils';
import { db, runId } from './db';
import { DEFAULT_CATEGORIES } from './defaults';
import type { Budget, Category, Recurring, Transaction } from './types';

const inMonth = (month: string) => [`${month}-01`, `${month}-31`] as const;

// Opérations

export const transactionsOfMonth = (month: string) => {
  const [from, to] = inMonth(month);
  return db.transactions.where('date').between(from, to, true, true).toArray();
};

export type NewTransaction = Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>;

export async function addTransaction(data: NewTransaction): Promise<Transaction> {
  const now = Date.now();
  const transaction = { ...data, id: uuid(), createdAt: now, updatedAt: now };
  await db.transactions.add(transaction);
  return transaction;
}

export const updateTransaction = (id: string, patch: Partial<NewTransaction>) =>
  db.transactions.update(id, { ...patch, updatedAt: Date.now() });

export const deleteTransaction = (id: string) => db.transactions.delete(id);
export const restoreTransaction = (transaction: Transaction) => db.transactions.put(transaction);

// Budgets

const budgetId = (month: string, categoryId: string) => `${month}:${categoryId}`;
export const budgetsOfMonth = (month: string) => db.budgets.where('month').equals(month).toArray();

export async function setBudget(month: string, categoryId: string, plannedCents: number) {
  const id = budgetId(month, categoryId);
  if (plannedCents <= 0) await db.budgets.delete(id);
  else await db.budgets.put({ id, month, categoryId, plannedCents });
}

/** Remplace le budget de `to` par celui de `from`. Renvoie l'ancien, pour pouvoir annuler. */
export function copyBudget(from: string, to: string): Promise<Budget[]> {
  return db.transaction('rw', db.budgets, async () => {
    const previous = await budgetsOfMonth(to);
    const source = await budgetsOfMonth(from);
    await replaceBudgets(to, source.map((b) => ({ ...b, id: budgetId(to, b.categoryId), month: to })));
    return previous;
  });
}

export function replaceBudgets(month: string, budgets: Budget[]) {
  return db.transaction('rw', db.budgets, async () => {
    await db.budgets.where('month').equals(month).delete();
    await db.budgets.bulkPut(budgets);
  });
}

// Catégories

export const allCategories = () => db.categories.orderBy('order').toArray();

export async function saveCategory(category: Omit<Category, 'order'> & { order?: number }) {
  const last = await db.categories.orderBy('order').last();
  await db.categories.put({ ...category, order: category.order ?? (last?.order ?? 0) + 1 });
}

/** Les catégories non retenues sont archivées : elles restent disponibles dans les réglages. */
export function finishOnboarding(selected: Set<string>) {
  return db.transaction('rw', db.categories, db.meta, async () => {
    await db.categories.bulkPut(DEFAULT_CATEGORIES.map((c) => ({ ...c, archived: !selected.has(c.id) })));
    await setMeta('onboardingDone', true);
    await setMeta('firstLaunchAt', Date.now());
  });
}

// Récurrences

/**
 * Crée les opérations récurrentes manquantes du mois. Sans doublon, même si deux
 * onglets la lancent en même temps : tout se passe dans une seule transaction.
 */
export function generateRecurring(month = currentMonth()): Promise<number> {
  return db.transaction('rw', db.recurrings, db.recurringRuns, db.transactions, async () => {
    let created = 0;
    for (const r of await db.recurrings.toArray()) {
      if (!r.active) continue;
      const id = runId(r.id, month);
      if (await db.recurringRuns.get(id)) continue;
      await db.recurringRuns.add({ id, recurringId: r.id, month });
      const txId = `rec:${id}`;
      if (await db.transactions.get(txId)) continue;
      const now = Date.now();
      await db.transactions.add({
        id: txId,
        date: `${month}-${String(r.dayOfMonth).padStart(2, '0')}`,
        amountCents: r.amountCents,
        type: r.type,
        categoryId: r.categoryId,
        note: r.label,
        recurringId: r.id,
        createdAt: now,
        updatedAt: now,
      });
      created++;
    }
    return created;
  });
}

/** `skipMonth` : ne rien créer pour ce mois-ci, l'opération a déjà été saisie à la main. */
export function saveRecurring(recurring: Recurring, skipMonth?: string) {
  return db.transaction('rw', db.recurrings, db.recurringRuns, async () => {
    await db.recurrings.put(recurring);
    if (skipMonth) {
      await db.recurringRuns.put({ id: runId(recurring.id, skipMonth), recurringId: recurring.id, month: skipMonth });
    }
  });
}

/** Les opérations déjà créées restent dans l'historique. */
export function deleteRecurring(id: string) {
  return db.transaction('rw', db.recurrings, db.recurringRuns, async () => {
    await db.recurringRuns.where('recurringId').equals(id).delete();
    await db.recurrings.delete(id);
  });
}

// Informations propres à l'appareil

export type MetaKey = 'onboardingDone' | 'firstLaunchAt' | 'lastExportAt' | 'exportSnoozedAt' | 'tourDone';
export const setMeta = (key: MetaKey, value: unknown) => db.meta.put({ key, value });
export async function getMetaNumber(key: MetaKey): Promise<number | null> {
  const value = (await db.meta.get(key))?.value;
  return typeof value === 'number' ? value : null;
}
export const getMetaFlag = async (key: MetaKey) => (await db.meta.get(key))?.value === true;

