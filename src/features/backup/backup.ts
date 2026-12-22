import { z } from 'zod';
import { APP } from '../../../app.config';
import { db, runsFromTransactions, SCHEMA_VERSION } from '../../db/db';
import { getMetaNumber, setMeta } from '../../db/repo';
import type { Category, Transaction } from '../../db/types';
import { isDay, today } from '../../lib/dates';
import { MAX_CENTS } from '../../lib/money';
import { UserError } from '../../lib/utils';

/** Identifiant du format. Ne change jamais, même si l'appli change de nom. */
const FORMAT = 'budget-local';
const DAY_MS = 24 * 60 * 60 * 1000;
const REMINDER_DAYS = 14;
const SNOOZE_DAYS = 3;

const id = z.string().min(1).max(200);
const type = z.enum(['expense', 'income']);
const cents = z.int().positive().max(MAX_CENTS);
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const timestamp = z.number().nonnegative();

const category = z.object({
  id, name: z.string().min(1).max(100), icon: z.string().max(20), color: z.string().regex(/^#[0-9a-f]{6}$/i), type, archived: z.boolean(), order: z.number(), rolloverFrom: month.optional(),
});
const budget = z.object({ id, month, categoryId: id, plannedCents: cents });
const transaction = z.object({
  id, date: z.string().refine(isDay), amountCents: cents, type, categoryId: id, note: z.string().max(1000).optional(), recurringId: id.optional(), goalId: id.optional(), createdAt: timestamp, updatedAt: timestamp,
});
const recurring = z.object({
  id, label: z.string().max(200), amountCents: cents, type, categoryId: id, dayOfMonth: z.int().min(1).max(28), active: z.boolean(),
});
const recurringRun = z.object({ id, recurringId: id, month });

const goal = z.object({
  id, name: z.string().min(1).max(100), icon: z.string().max(20), targetCents: cents, initialCents: z.int().min(0).max(MAX_CENTS), targetMonth: month.optional(), createdAt: timestamp,
});

const dataV1 = z.object({
  categories: z.array(category), budgets: z.array(budget), transactions: z.array(transaction), recurrings: z.array(recurring),
});
const dataV2 = dataV1.extend({ recurringRuns: z.array(recurringRun) });
const dataV3 = dataV2.extend({ goals: z.array(goal) });
const header = z.object({ app: z.literal(FORMAT), schemaVersion: z.int().positive(), exportedAt: z.string(), data: z.unknown() });

export type BackupData = z.infer<typeof dataV3>;
export interface Backup {
  app: typeof FORMAT;
  schemaVersion: number;
  exportedAt: string;
  data: BackupData;
}

export function createBackup(now = new Date()): Promise<Backup> {
  return db.transaction('r', [db.categories, db.budgets, db.transactions, db.recurrings, db.recurringRuns, db.goals], async () => {
    const [categories, budgets, transactions, recurrings, recurringRuns, goals] = await Promise.all([
      db.categories.toArray(), db.budgets.toArray(), db.transactions.toArray(), db.recurrings.toArray(), db.recurringRuns.toArray(), db.goals.toArray(),
    ]);
    return {
      app: FORMAT,
      schemaVersion: SCHEMA_VERSION,
      exportedAt: now.toISOString(),
      data: { categories, budgets, transactions, recurrings, recurringRuns, goals },
    };
  });
}

/** Valide tout le fichier avant la moindre écriture. */
export function parseBackup(text: string): Backup {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new UserError('Ce fichier n’est pas une sauvegarde de l’application.');
  }
  const head = header.safeParse(json);
  if (!head.success) throw new UserError('Ce fichier n’est pas une sauvegarde de l’application.');
  const { schemaVersion, exportedAt } = head.data;
  if (schemaVersion > SCHEMA_VERSION) {
    throw new UserError('Cette sauvegarde vient d’une version plus récente. Mets d’abord l’application à jour.');
  }
  const damaged = new UserError('Cette sauvegarde est abîmée : rien n’a été modifié.');
  const data = readData(schemaVersion, head.data.data);
  if (!data) throw damaged;
  const types = new Map(data.categories.map((c) => [c.id, c.type]));
  const consistent =
    [...data.transactions, ...data.recurrings].every((x) => types.get(x.categoryId) === x.type) &&
    data.budgets.every((b) => types.has(b.categoryId));
  if (!consistent) throw damaged;
  return { app: FORMAT, schemaVersion: SCHEMA_VERSION, exportedAt, data };
}

/** Lit les données de la version indiquée et les amène à la version actuelle. */
function readData(version: number, raw: unknown): BackupData | null {
  if (version === 1) {
    const v1 = dataV1.safeParse(raw).data;
    return v1 ? { ...v1, recurringRuns: runsFromTransactions(v1.transactions), goals: [] } : null;
  }
  if (version === 2) {
    const v2 = dataV2.safeParse(raw).data;
    return v2 ? { ...v2, goals: [] } : null;
  }
  return dataV3.safeParse(raw).data ?? null;
}

export function restoreBackup({ data }: Backup, mode: 'merge' | 'replace') {
  const tables = [db.categories, db.budgets, db.transactions, db.recurrings, db.recurringRuns, db.goals];
  return db.transaction('rw', tables, async () => {
    if (mode === 'replace') {
      await Promise.all(tables.map((t) => t.clear()));
      await db.categories.bulkAdd(data.categories as Category[]);
      await db.budgets.bulkAdd(data.budgets);
      await db.transactions.bulkAdd(data.transactions as Transaction[]);
      await db.recurrings.bulkAdd(data.recurrings);
      await db.recurringRuns.bulkAdd(data.recurringRuns);
      await db.goals.bulkAdd(data.goals);
      return;
    }
    // Fusion : on ajoute ce qui manque ; une opération modifiée plus récemment gagne.
    const missing = async <T extends { id: string }>(table: { toCollection(): { primaryKeys(): PromiseLike<unknown[]> } }, rows: T[]) => {
      const known = new Set(await table.toCollection().primaryKeys());
      return rows.filter((r) => !known.has(r.id));
    };
    await db.categories.bulkAdd(await missing(db.categories, data.categories));
    await db.budgets.bulkAdd(await missing(db.budgets, data.budgets));
    await db.recurrings.bulkAdd(await missing(db.recurrings, data.recurrings));
    await db.recurringRuns.bulkAdd(await missing(db.recurringRuns, data.recurringRuns));
    await db.goals.bulkAdd(await missing(db.goals, data.goals));
    const local = new Map((await db.transactions.toArray()).map((t) => [t.id, t.updatedAt]));
    await db.transactions.bulkPut(data.transactions.filter((t) => t.updatedAt > (local.get(t.id) ?? -1)));
  });
}

/** Partage natif sur mobile (Fichiers, AirDrop, Mail), sinon téléchargement. Renvoie false si annulé. */
export async function exportBackup(): Promise<boolean> {
  const backup = await createBackup();
  const name = `sauvegarde-${APP.slug}-${today()}.json`;
  const file = new File([JSON.stringify(backup)], name, { type: 'application/json' });
  const touch = matchMedia('(pointer: coarse)').matches;
  let shared = false;
  if (touch && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      shared = true;
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return false;
      // Partage refusé par le système : on passe au téléchargement.
    }
  }
  if (!shared) {
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
  await setMeta('lastExportAt', Date.now());
  return true;
}

export function isBackupDue(x: { hasData: boolean; firstLaunchAt: number | null; lastExportAt: number | null; snoozedAt: number | null; now: number }): boolean {
  if (!x.hasData) return false;
  if (x.snoozedAt !== null && x.now - x.snoozedAt < SNOOZE_DAYS * DAY_MS) return false;
  return x.now - (x.lastExportAt ?? x.firstLaunchAt ?? x.now) >= REMINDER_DAYS * DAY_MS;
}

export async function backupDue(now = Date.now()): Promise<boolean> {
  const [count, firstLaunchAt, lastExportAt, snoozedAt] = await Promise.all([
    db.transactions.count(), getMetaNumber('firstLaunchAt'), getMetaNumber('lastExportAt'), getMetaNumber('exportSnoozedAt'),
  ]);
  return isBackupDue({ hasData: count > 0, firstLaunchAt, lastExportAt, snoozedAt, now });
}
