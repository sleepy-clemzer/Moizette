import Dexie, { type Table } from 'dexie';
import type { Budget, Category, Goal, Meta, Recurring, RecurringRun, Transaction } from './types';

/** Ne JAMAIS changer ce nom : les données des utilisateurs y sont rattachées. */
export const DB_NAME = 'budget-local';
export const SCHEMA_VERSION = 3;

export const V1_STORES = {
  categories: 'id, type, order',
  budgets: 'id, month, categoryId',
  transactions: 'id, date, categoryId, recurringId',
  recurrings: 'id',
  meta: 'key',
};

export const runId = (recurringId: string, month: string) => `${recurringId}:${month}`;

export class BudgetDB extends Dexie {
  categories!: Table<Category, string>;
  budgets!: Table<Budget, string>;
  transactions!: Table<Transaction, string>;
  recurrings!: Table<Recurring, string>;
  recurringRuns!: Table<RecurringRun, string>;
  goals!: Table<Goal, string>;
  meta!: Table<Meta, string>;

  constructor(name = DB_NAME) {
    super(name);
    this.version(1).stores(V1_STORES);
    // v2 : registre des récurrences déjà générées, reconstruit depuis les opérations existantes.
    this.version(2)
      .stores({ recurringRuns: 'id, recurringId' })
      .upgrade(async (tx) => {
        const generated = await tx
          .table<Transaction, string>('transactions')
          .filter((t) => Boolean(t.recurringId))
          .toArray();
        await tx.table<RecurringRun, string>('recurringRuns').bulkPut(runsFromTransactions(generated));
      });
    // v3 : objectifs d'épargne. Les champs ajoutés sont facultatifs, rien à convertir.
    this.version(3).stores({ goals: 'id', transactions: 'id, date, categoryId, recurringId, goalId' });
  }
}

export function runsFromTransactions(transactions: Transaction[]): RecurringRun[] {
  const runs = new Map<string, RecurringRun>();
  for (const { recurringId, date } of transactions) {
    if (!recurringId) continue;
    const month = date.slice(0, 7);
    const id = runId(recurringId, month);
    runs.set(id, { id, recurringId, month });
  }
  return [...runs.values()];
}

export const db = new BudgetDB();
