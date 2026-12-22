import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../../db/db';
import { addTransaction, finishOnboarding, generateRecurring, saveRecurring, setBudget, updateTransaction } from '../../db/repo';
import { DEFAULT_CATEGORIES } from '../../db/defaults';
import { createBackup, isBackupDue, parseBackup, restoreBackup } from './backup';

const clear = () => Promise.all(db.tables.map((t) => t.clear()));

beforeEach(async () => {
  await clear();
  await finishOnboarding(new Set(DEFAULT_CATEGORIES.map((c) => c.id)));
  await setBudget('2026-12', 'cat-courses', 40000);
  await addTransaction({ date: '2026-12-10', amountCents: 1999, type: 'expense', categoryId: 'cat-courses', note: 'Légumes « bio » 🥕' });
  await saveRecurring({ id: 'r1', label: 'Loyer', amountCents: 75000, type: 'expense', categoryId: 'cat-logement', dayOfMonth: 5, active: true });
  await generateRecurring('2026-12');
});

const snapshot = async () => (await createBackup(new Date(0))).data;

describe('sauvegarde et restauration', () => {
  it('aller-retour sans aucune perte', async () => {
    const before = await snapshot();
    const text = JSON.stringify(await createBackup());
    await clear();
    await restoreBackup(parseBackup(text), 'replace');
    expect(await snapshot()).toEqual(before);
    expect(await generateRecurring('2026-12')).toBe(0);
  });

  it('remplace tout', async () => {
    const backup = parseBackup(JSON.stringify(await createBackup()));
    await addTransaction({ date: '2026-12-11', amountCents: 5, type: 'expense', categoryId: 'cat-divers' });
    await restoreBackup(backup, 'replace');
    expect(await db.transactions.count()).toBe(2);
  });

  it('fusionne sans doublon ni perte, la version la plus récente gagne', async () => {
    const [first] = await db.transactions.where('date').equals('2026-12-10').toArray();
    const backup = parseBackup(JSON.stringify(await createBackup()));
    backup.data.transactions.find((t) => t.id === first!.id)!.amountCents = 1;
    await addTransaction({ date: '2026-12-11', amountCents: 5, type: 'expense', categoryId: 'cat-divers' });
    await updateTransaction(first!.id, { amountCents: 2500 });
    await db.transactions.update(first!.id, { updatedAt: first!.updatedAt + 1000 });
    await restoreBackup(backup, 'merge');
    expect(await db.transactions.count()).toBe(3);
    expect((await db.transactions.get(first!.id))?.amountCents).toBe(2500);

    backup.data.transactions.find((t) => t.id === first!.id)!.updatedAt = first!.updatedAt + 5000;
    await restoreBackup(backup, 'merge');
    expect((await db.transactions.get(first!.id))?.amountCents).toBe(1);
  });

  it('lit une sauvegarde du schéma v1', async () => {
    const { recurringRuns: _, ...data } = await snapshot();
    const old = parseBackup(JSON.stringify({ app: 'budget-local', schemaVersion: 1, exportedAt: 'x', data }));
    expect(old.data.recurringRuns).toEqual([{ id: 'r1:2026-12', recurringId: 'r1', month: '2026-12' }]);
  });

  it('refuse les fichiers invalides', async () => {
    const good = await createBackup();
    const broken = (change: (b: typeof good) => void) => {
      const copy = structuredClone(good);
      change(copy);
      return () => parseBackup(JSON.stringify(copy));
    };
    expect(() => parseBackup('coucou')).toThrow('n’est pas une sauvegarde');
    expect(() => parseBackup('{"app":"autre"}')).toThrow('n’est pas une sauvegarde');
    expect(broken((b) => { b.schemaVersion = 99; })).toThrow('plus récente');
    expect(broken((b) => { b.data.transactions[0]!.amountCents = 12.5; })).toThrow('abîmée');
    expect(broken((b) => { b.data.transactions[0]!.date = '2026-02-31'; })).toThrow('abîmée');
    expect(broken((b) => { b.data.transactions[0]!.categoryId = 'inconnue'; })).toThrow('abîmée');
  });
});

it('rappelle la sauvegarde après 14 jours', () => {
  const day = 86_400_000;
  const base = { hasData: true, firstLaunchAt: 0, lastExportAt: null, snoozedAt: null };
  expect(isBackupDue({ ...base, now: 13 * day })).toBe(false);
  expect(isBackupDue({ ...base, now: 14 * day })).toBe(true);
  expect(isBackupDue({ ...base, hasData: false, now: 90 * day })).toBe(false);
  expect(isBackupDue({ ...base, lastExportAt: 10 * day, now: 20 * day })).toBe(false);
  expect(isBackupDue({ ...base, snoozedAt: 14 * day, now: 16 * day })).toBe(false);
  expect(isBackupDue({ ...base, snoozedAt: 14 * day, now: 17 * day })).toBe(true);
});
