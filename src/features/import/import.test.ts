import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_CATEGORIES } from '../../db/defaults';
import type { Transaction } from '../../db/types';
import { detectMapping, parseDate, readTable } from '../../lib/csv';
import { convertTable, detectSign } from './convert';

async function run(name: string, existing: Transaction[] = []) {
  const table = await readTable(new File([readFileSync(`samples/${name}`)], name));
  const options = {
    mapping: table.mapping,
    sign: detectSign(table, table.mapping),
    fallback: { expense: 'cat-divers', income: 'cat-autres-revenus' },
  };
  const result = convertTable(table, options, DEFAULT_CATEGORIES, existing);
  return {
    ...result,
    short: result.accepted.map(({ entry: e }) => [e.date, e.type, e.amountCents, e.categoryId, e.note]),
  };
}

const stored = (entries: Awaited<ReturnType<typeof run>>['accepted']): Transaction[] =>
  entries.map(({ entry }, i) => ({ ...entry, id: String(i), createdAt: 0, updatedAt: 0 }));

describe('import des fichiers d’exemple', () => {
  it('relevé bancaire Windows-1252 avec débit et crédit', async () => {
    const r = await run('releve-banque.csv');
    expect(r.short).toEqual([
      ['2026-12-01', 'income', 215000, 'cat-autres-revenus', 'VIREMENT SALAIRE'],
      ['2026-12-02', 'expense', 6490, 'cat-divers', 'PRLV ÉLECTRICITÉ'],
      ['2026-12-03', 'expense', 320, 'cat-divers', 'CB BOULANGERIE'],
      ['2026-12-03', 'expense', 320, 'cat-divers', 'CB BOULANGERIE'],
    ]);
    expect(r.ignored).toEqual([
      { line: 9, reason: 'date illisible (« 31/02/2026 »)' },
      { line: 10, reason: 'montant manquant' },
    ]);
  });

  it('tableau simple avec catégories', async () => {
    const r = await run('depenses-simple.csv');
    expect(r.short).toEqual([
      ['2026-12-15', 'expense', 4590, 'cat-courses', 'Supermarché'],
      ['2026-12-16', 'expense', 1850, 'cat-restaurants', 'Déjeuner'],
      ['2026-12-17', 'expense', 123456, 'cat-divers', 'Canapé'],
      ['2026-12-18', 'income', 20000, 'cat-salaire', 'Prime'],
    ]);
    expect(r.ignored).toEqual([{ line: 6, reason: 'montant illisible (« douze »)' }]);
  });

  it('format anglais séparé par des virgules', async () => {
    expect((await run('export-virgule.csv')).short).toEqual([
      ['2026-12-10', 'expense', 5900, 'cat-divers', 'Train, aller-retour'],
      ['2026-12-11', 'income', 2550, 'cat-autres-revenus', 'Remboursement'],
    ]);
  });

  it('fichier sans en-tête', async () => {
    expect((await run('sans-entete.csv')).short).toEqual([
      ['2026-12-12', 'expense', 6230, 'cat-divers', 'Essence'],
      ['2026-12-13', 'expense', 890, 'cat-divers', 'Péage'],
    ]);
  });

  it('classeur Excel', async () => {
    const r = await run('depenses.xlsx');
    expect(r.short).toEqual([
      ['2026-12-01', 'expense', 75000, 'cat-logement', 'Loyer décembre'],
      ['2026-12-03', 'expense', 2340, 'cat-courses', 'Marché'],
      ['2026-12-05', 'expense', 1190, 'cat-loisirs', 'Cinéma'],
      ['2026-12-06', 'expense', 820, 'cat-sante', 'Pharmacie'],
    ]);
    expect(r.ignored).toEqual([{ line: 6, reason: 'montant manquant' }]);
  });

  it('ignore un fichier déjà importé, sans confondre deux lignes identiques', async () => {
    const first = await run('releve-banque.csv');
    const again = await run('releve-banque.csv', stored(first.accepted));
    expect(again.accepted).toEqual([]);
    expect(again.ignored.filter((i) => i.reason === 'déjà enregistrée')).toHaveLength(4);
    const partial = await run('releve-banque.csv', stored(first.accepted.slice(0, 3)));
    expect(partial.accepted).toHaveLength(1);
  });
});

it('reconnaît les en-têtes ambigus', () => {
  expect(detectMapping(['Date de valeur', "Type d'opération", 'Montant débit', 'Montant crédit', 'Libellé'])).toEqual({ date: 0, type: 1, debit: 2, credit: 3, label: 4 });
  expect(detectMapping(['Date', 'Libellé', 'Montant (EUR)', 'Solde'])).toEqual({ date: 0, label: 1, amount: 2 });
});

it.each([
  ['5/1/2026', '2026-01-05'],
  ['05-01-26', '2026-01-05'],
  ['2026-01-05T10:00:00', '2026-01-05'],
  ['05/01/2026 14:32', '2026-01-05'],
  ['12/25/2026', null],
  ['hier', null],
])('lit la date %s', (text, day) => expect(parseDate(text)).toBe(day));

it('refuse un fichier vide', async () => {
  await expect(readTable(new File([''], 'vide.csv'))).rejects.toThrow('Aucune ligne');
});
