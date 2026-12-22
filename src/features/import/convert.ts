import { z } from 'zod';
import type { NewTransaction } from '../../db/repo';
import type { Category, EntryType, Transaction } from '../../db/types';
import { parseDate, type Mapping, type Table } from '../../lib/csv';
import { parseAmount } from '../../lib/money';
import { normalize } from '../../lib/utils';

/** `signed` : négatif = dépense, positif = revenu. */
export type SignMode = 'signed' | 'expense' | 'income';

export interface ImportOptions {
  mapping: Mapping;
  sign: SignMode;
  fallback: Record<EntryType, string>;
}

export interface ImportResult {
  accepted: { line: number; entry: NewTransaction }[];
  ignored: { line: number; reason: string }[];
}

const importedRow = z.object({
  date: z.string().transform((value, ctx) => {
    const day = parseDate(value);
    if (day) return day;
    ctx.addIssue({ code: 'custom', message: value ? `date illisible (« ${value.slice(0, 30)} »)` : 'date manquante' });
    return z.NEVER;
  }),
  amountCents: z.int().positive('montant nul'),
  type: z.enum(['expense', 'income']),
  categoryId: z.string().min(1, 'catégorie manquante'),
  note: z.string().transform((s) => s.replace(/\s+/g, ' ').trim().slice(0, 200) || undefined),
});

const cell = (cells: string[], index: number | undefined) => (index === undefined ? '' : (cells[index] ?? '').trim());

/** Montant signé de la ligne, ou la raison pour laquelle il est inutilisable. */
function readAmount(cells: string[], mapping: Mapping): number | string {
  const read = (index: number | undefined) => {
    const text = cell(cells, index);
    return text === '' ? 0 : (parseAmount(text) ?? `montant illisible (« ${text.slice(0, 30)} »)`);
  };
  if (mapping.amount !== undefined) return cell(cells, mapping.amount) === '' ? 'montant manquant' : read(mapping.amount);
  const debit = read(mapping.debit);
  const credit = read(mapping.credit);
  if (typeof debit === 'string') return debit;
  if (typeof credit === 'string') return credit;
  if (debit === 0 && credit === 0) return 'montant manquant';
  return Math.abs(credit) - Math.abs(debit);
}

/** Un montant négatif quelque part indique un relevé signé ; sinon, une liste de dépenses. */
export function detectSign(table: Table, mapping: Mapping): SignMode {
  if (mapping.amount === undefined) return 'signed';
  return table.rows.some((r) => (parseAmount(cell(r.cells, mapping.amount)) ?? 0) < 0) ? 'signed' : 'expense';
}

function readType(text: string): EntryType | null {
  const s = normalize(text);
  if (/^(depense|debit|sortie|expense)/.test(s)) return 'expense';
  if (/^(revenu|credit|entree|recette|income)/.test(s)) return 'income';
  return null;
}

const signature = (t: Pick<Transaction, 'date' | 'amountCents' | 'type' | 'note'>) =>
  [t.date, t.amountCents, t.type, normalize(t.note ?? '')].join('|');

export function convertTable(table: Table, options: ImportOptions, categories: Category[], existing: Transaction[]): ImportResult {
  const { mapping, sign, fallback } = options;
  const result: ImportResult = { accepted: [], ignored: [] };
  const find = (name: string, type?: EntryType) =>
    name ? categories.find((c) => normalize(c.name) === normalize(name) && (!type || c.type === type)) : undefined;
  // Compteur et non simple présence : deux cafés identiques dans le fichier sont légitimes.
  const known = new Map<string, number>();
  for (const t of existing) known.set(signature(t), (known.get(signature(t)) ?? 0) + 1);

  for (const { line, cells } of table.rows) {
    const amount = readAmount(cells, mapping);
    if (typeof amount === 'string') {
      result.ignored.push({ line, reason: amount });
      continue;
    }
    const categoryName = cell(cells, mapping.category);
    const signed: EntryType = amount < 0 ? 'expense' : 'income';
    const type =
      readType(cell(cells, mapping.type)) ??
      (sign === 'signed' ? signed : (find(categoryName, sign) ?? find(categoryName))?.type ?? sign);
    const parsed = importedRow.safeParse({
      date: cell(cells, mapping.date),
      amountCents: Math.abs(amount),
      type,
      categoryId: find(categoryName, type)?.id ?? fallback[type],
      note: cell(cells, mapping.label),
    });
    if (!parsed.success) {
      result.ignored.push({ line, reason: [...new Set(parsed.error.issues.map((i) => i.message))].join(', ') });
      continue;
    }
    const key = signature(parsed.data);
    const seen = known.get(key) ?? 0;
    if (seen > 0) {
      known.set(key, seen - 1);
      result.ignored.push({ line, reason: 'déjà enregistrée' });
      continue;
    }
    result.accepted.push({ line, entry: parsed.data });
  }
  return result;
}
