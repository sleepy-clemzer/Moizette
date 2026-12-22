import Papa from 'papaparse';
import { dayNumeric, isDay } from './dates';
import { normalize, UserError } from './utils';

export type Role = 'date' | 'amount' | 'debit' | 'credit' | 'label' | 'category' | 'type';
/** Numéro de colonne pour chaque rôle reconnu. */
export type Mapping = Partial<Record<Role, number>>;

export interface Table {
  headers: string[];
  rows: { line: number; cells: string[] }[];
  mapping: Mapping;
}

export const MAX_FILE_BYTES = 10 * 1024 * 1024;

/** Excel et beaucoup de banques exportent en Windows-1252 : repli si l'UTF-8 est invalide. */
export function decodeText(buffer: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder('windows-1252').decode(buffer);
  }
}

/** Choisit le séparateur qui donne le tableau le plus régulier et le plus large. */
export function parseCsv(text: string): string[][] {
  let best: { score: number; rows: string[][] } = { score: -1, rows: [] };
  for (const delimiter of [';', '\t', ',', '|']) {
    const rows = Papa.parse<string[]>(text, { delimiter }).data;
    const widths = new Map<number, number>();
    for (const r of rows) if (r.length > 1) widths.set(r.length, (widths.get(r.length) ?? 0) + 1);
    const score = Math.max(0, ...[...widths].map(([width, count]) => (width - 1) * count));
    if (score > best.score) best = { score, rows };
  }
  return best.rows;
}

/** Lit la première feuille non vide. SheetJS n'est chargé que si un fichier Excel est choisi. */
export async function parseXlsx(buffer: ArrayBuffer): Promise<string[][]> {
  const { read, utils, SSF } = await import('xlsx');
  const book = read(buffer, { cellNF: true, cellFormula: false, cellHTML: false });
  const date1904 = book.Workbook?.WBProps?.date1904 ?? false;
  for (const name of book.SheetNames) {
    const sheet = book.Sheets[name];
    if (!sheet?.['!ref']) continue;
    const range = utils.decode_range(sheet['!ref']);
    const rows: string[][] = [];
    for (let r = range.s.r; r <= range.e.r; r++) {
      const cells: string[] = [];
      for (let c = range.s.c; c <= range.e.c; c++) {
        const cell = sheet[utils.encode_cell({ r, c })] as { t: string; v?: unknown; z?: unknown } | undefined;
        if (cell?.t === 'n' && typeof cell.v === 'number') {
          if (typeof cell.z === 'string' && SSF.is_date(cell.z)) {
            const d = SSF.parse_date_code(cell.v, { date1904 });
            cells.push(`${d.y}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(2, '0')}`);
          } else {
            // Excel stocke des flottants (12.100000000000001) : arrondi au centime.
            cells.push(String(Number(cell.v.toFixed(2))));
          }
        } else {
          cells.push(cell?.v === undefined || cell.t === 'e' ? '' : String(cell.v));
        }
      }
      rows.push(cells);
    }
    if (rows.some((r) => r.some((c) => c.trim()))) return rows;
  }
  return [];
}

export async function readTable(file: File): Promise<Table> {
  if (file.size > MAX_FILE_BYTES) throw new UserError('Ce fichier dépasse 10 Mo. Découpe-le en plusieurs fichiers.');
  const buffer = await file.arrayBuffer();
  const isExcel = /\.xlsx?$/i.test(file.name);
  const raw = isExcel ? await parseXlsx(buffer) : parseCsv(decodeText(buffer));
  const table = detectTable(raw);
  if (table.rows.length === 0) throw new UserError('Aucune ligne à importer dans ce fichier.');
  return table;
}

/** « 22/12/2026 », « 22-12-26 », « 2026-12-22 », avec ou sans heure. Jour avant mois, à la française. */
export function parseDate(text: string): string | null {
  const s = text.trim();
  const iso = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T ].*)?$/.exec(s);
  const french = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?: .*)?$/.exec(s);
  let parts: [string, string, string] | null = null;
  if (iso) parts = [iso[1]!, iso[2]!, iso[3]!];
  else if (french) parts = [french[3]!.length === 2 ? `20${french[3]}` : french[3]!, french[2]!, french[1]!];
  if (!parts) return null;
  const day = `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
  return isDay(day) && Number(parts[0]) >= 1970 ? day : null;
}

/** Aperçu lisible d'une date reconnue. */
export const previewDate = (text: string) => {
  const day = parseDate(text);
  return day ? dayNumeric(day) : text;
};

// L'ordre compte : « Date de valeur » est une date, « Type d'opération » un type.
const KEYWORDS: [Role, string[]][] = [
  ['date', ['date', 'jour', 'day']],
  ['debit', ['debit', 'depenses', 'depense', 'sortie']],
  ['credit', ['credit', 'recettes', 'recette', 'entree']],
  ['amount', ['montant', 'amount', 'somme', 'prix', 'valeur']],
  ['category', ['categorie', 'category', 'rubrique', 'poste']],
  ['type', ['type', 'sens']],
  ['label', ['libelle', 'description', 'intitule', 'label', 'note', 'motif', 'detail', 'commentaire', 'nom', 'operation']],
];

export function detectMapping(headers: string[]): Mapping {
  const names = headers.map(normalize);
  const mapping: Mapping = {};
  const used = new Set<number>();
  for (const [role, words] of KEYWORDS) {
    let best = { score: 0, index: -1 };
    names.forEach((name, index) => {
      if (!name || used.has(index) || (role !== 'date' && name.startsWith('date'))) return;
      words.forEach((word, rank) => {
        const fit = name === word ? 3 : name.startsWith(word) ? 2 : new RegExp(`\\b${word}`).test(name) ? 1 : 0;
        const score = fit === 0 ? 0 : fit * 100 - rank;
        if (score > best.score) best = { score, index };
      });
    });
    if (best.index >= 0) {
      mapping[role] = best.index;
      used.add(best.index);
    }
  }
  // Une colonne Débit ou Crédit seule n'est utile qu'en l'absence de montant.
  if (mapping.amount !== undefined) {
    delete mapping.debit;
    delete mapping.credit;
  }
  return mapping;
}

const isUsable = (m: Mapping) => m.date !== undefined && (m.amount !== undefined || m.debit !== undefined || m.credit !== undefined);

/** Sans en-tête : reconnaît les colonnes à leur contenu. */
function guessFromContent(rows: string[][]): Mapping {
  const width = Math.max(0, ...rows.map((r) => r.length));
  const columns = Array.from({ length: width }, (_, i) => rows.map((r) => (r[i] ?? '').trim()));
  const best = (score: (cell: string) => number, skip: (number | undefined)[]) => {
    const scores = columns.map((cells, i) => (skip.includes(i) ? 0 : cells.reduce((sum, c) => sum + score(c), 0)));
    const max = Math.max(0, ...scores);
    return max > 0 ? scores.indexOf(max) : undefined;
  };
  const mapping: Mapping = {};
  const date = best((c) => (parseDate(c) ? 1 : 0), []);
  // Les décimales comptent plus : elles distinguent un montant d'un numéro.
  const amount = best((c) => (/^[-+(]?[\d\s\u00a0\u202f.,]*\d[\d\s\u00a0\u202f.,]*\)?\s*€?$/.test(c) ? (/[.,]\d{1,2}\D*$/.test(c) ? 2 : 1) : 0), [date]);
  const label = best((c) => (/[a-z]/i.test(c) ? c.length : 0), [date, amount]);
  if (date !== undefined) mapping.date = date;
  if (amount !== undefined) mapping.amount = amount;
  if (label !== undefined) mapping.label = label;
  return mapping;
}

/** Trouve l'en-tête (même après les lignes d'introduction d'un relevé bancaire). */
export function detectTable(raw: string[][]): Table {
  const isBlank = (cells: string[]) => cells.every((c) => !c.trim());
  const headerAt = raw.slice(0, 30).findIndex((cells) => isUsable(detectMapping(cells)));
  const width = Math.max(0, ...raw.map((r) => r.length));
  const rows = raw
    .map((cells, i) => ({ line: i + 1, cells: cells.map((c) => c.trim()) }))
    .slice(headerAt + 1)
    .filter((r) => !isBlank(r.cells));
  const names = headerAt >= 0 ? raw[headerAt]! : [];
  return {
    headers: Array.from({ length: width }, (_, i) => names[i]?.trim() || `Colonne ${i + 1}`),
    rows,
    mapping: headerAt >= 0 ? detectMapping(names) : guessFromContent(rows.map((r) => r.cells)),
  };
}
