import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { useToast } from '../../components/Toast';
import { CategoryIcon, Field, Screen } from '../../components/ui';
import { db } from '../../db/db';
import type { Category, EntryType } from '../../db/types';
import { readTable, type Mapping, type Role, type Table } from '../../lib/csv';
import { dayNumeric } from '../../lib/dates';
import { formatCents } from '../../lib/money';
import { plural, UserError, uuid } from '../../lib/utils';
import { convertTable, detectSign, type ImportResult, type SignMode } from './convert';

const ROLE_LABELS: [Role, string][] = [
  ['date', 'Date'],
  ['amount', 'Montant'],
  ['debit', 'Débit'],
  ['credit', 'Crédit'],
  ['label', 'Libellé'],
  ['category', 'Catégorie'],
  ['type', 'Dépense ou revenu'],
];

type Step =
  | { name: 'choose'; error?: string }
  | { name: 'map'; fileName: string; table: Table; mapping: Mapping }
  | { name: 'done'; ids: string[]; ignored: ImportResult['ignored'] };

export function ImportScreen({ categories }: { categories: Category[] }) {
  const toast = useToast();
  const [step, setStep] = useState<Step>({ name: 'choose' });
  const [busy, setBusy] = useState(false);

  async function open(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    try {
      const table = await readTable(file);
      setStep({ name: 'map', fileName: file.name, table, mapping: table.mapping });
    } catch (e) {
      setStep({ name: 'choose', error: e instanceof UserError ? e.message : 'Impossible de lire ce fichier. Vérifie qu’il s’agit bien d’un CSV ou d’un Excel.' });
    } finally {
      setBusy(false);
    }
  }

  async function commit(result: ImportResult) {
    setBusy(true);
    const now = Date.now();
    // Les premières lignes restent au-dessus à date égale.
    const rows = result.accepted.map(({ entry }, i) => ({ ...entry, id: uuid(), createdAt: now - i, updatedAt: now }));
    await db.transactions.bulkAdd(rows);
    setBusy(false);
    setStep({ name: 'done', ids: rows.map((r) => r.id), ignored: result.ignored });
  }

  return (
    <Screen title="Importer un fichier" back="#/reglages">
      {step.name === 'choose' && (
        <div className="space-y-4">
          <p>Récupère un relevé de ta banque ou un tableau de dépenses, au format <strong>CSV</strong> ou <strong>Excel</strong>. Le fichier est lu sur ton téléphone, il n’est envoyé nulle part.</p>
          <p className="text-doux">Il faut au minimum une colonne de dates et une colonne de montants. Tu vérifies tout avant d’importer.</p>
          <label className="btn-principal w-full cursor-pointer focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-lien">
            {busy ? 'Lecture en cours…' : 'Choisir un fichier'}
            <input type="file" className="sr-only" disabled={busy} accept=".csv,.txt,.xlsx,.xls,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(e) => { void open(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
          {step.error && <p role="alert" className="rounded-2xl bg-creux p-4 font-semibold text-depasse">{step.error}</p>}
        </div>
      )}
      {step.name === 'map' && (
        <MapStep
          {...step}
          busy={busy}
          categories={categories}
          onMapping={(mapping) => setStep({ ...step, mapping })}
          onCancel={() => setStep({ name: 'choose' })}
          onImport={(r) => void commit(r)}
        />
      )}
      {step.name === 'done' && (
        <div className="space-y-4">
          <section className="rounded-3xl bg-foret p-5 text-sur-foret" role="status">
            <p className="text-2xl font-bold">{plural(step.ids.length, 'ligne importée', 'lignes importées')}</p>
            <p className="text-sur-foret-doux">{step.ignored.length === 0 ? 'Aucune ligne ignorée.' : plural(step.ignored.length, 'ligne ignorée', 'lignes ignorées')}</p>
          </section>
          <IgnoredList ignored={step.ignored} open />
          <a href="#/historique" className="btn-principal w-full">Voir l’historique</a>
          <button className="btn-second w-full" onClick={() => setStep({ name: 'choose' })}>Importer un autre fichier</button>
          {step.ids.length > 0 && (
            <button className="btn-danger w-full" onClick={async () => {
              await db.transactions.bulkDelete(step.ids);
              setStep({ name: 'choose' });
              toast({ message: 'Import annulé' });
            }}>Annuler cet import</button>
          )}
        </div>
      )}
    </Screen>
  );
}

function MapStep(props: {
  fileName: string;
  table: Table;
  mapping: Mapping;
  busy: boolean;
  categories: Category[];
  onMapping: (m: Mapping) => void;
  onCancel: () => void;
  onImport: (r: ImportResult) => void;
}) {
  const { table, mapping, categories } = props;
  const existing = useLiveQuery(() => db.transactions.toArray());
  const [chosenSign, setSign] = useState<SignMode | null>(null);
  const sign = chosenSign ?? detectSign(table, mapping);
  const firstOf = (type: EntryType, preferred: string) =>
    (categories.find((c) => c.id === preferred && !c.archived) ?? categories.find((c) => c.type === type && !c.archived) ?? categories.find((c) => c.type === type))?.id ?? '';
  const [fallback, setFallback] = useState({ expense: firstOf('expense', 'cat-divers'), income: firstOf('income', 'cat-autres-revenus') });
  const usable = mapping.date !== undefined && (mapping.amount !== undefined || mapping.debit !== undefined || mapping.credit !== undefined);
  const result = useMemo(
    () => (usable && existing ? convertTable(table, { mapping, sign, fallback }, categories, existing) : null),
    [usable, existing, table, mapping, sign, fallback, categories],
  );
  const byId = new Map(categories.map((c) => [c.id, c]));
  const preview = useMemo(() => {
    if (!result) return [];
    const rows = [
      ...result.accepted.map((a) => ({ line: a.line, entry: a.entry, reason: undefined })),
      ...result.ignored.map((i) => ({ line: i.line, entry: undefined, reason: i.reason })),
    ];
    return rows.sort((a, b) => a.line - b.line).slice(0, 10);
  }, [result]);

  const setRole = (role: Role, value: string) => {
    const next = { ...mapping };
    if (value === '') delete next[role];
    else {
      const index = Number(value);
      for (const [other] of ROLE_LABELS) if (next[other] === index) delete next[other];
      next[role] = index;
      if (role === 'amount') {
        delete next.debit;
        delete next.credit;
      }
      if (role === 'debit' || role === 'credit') delete next.amount;
    }
    props.onMapping(next);
  };

  return (
    <div className="space-y-6">
      <p className="break-words text-doux">{props.fileName}, {plural(table.rows.length, 'ligne')}</p>

      <section>
        <h2 className="mb-2 text-lg font-bold">1. Vérifie les colonnes</h2>
        <div className="carte grid grid-cols-2 gap-3 p-4">
          {ROLE_LABELS.map(([role, label]) => (
            <Field key={role} label={label}>
              <select className="champ" value={mapping[role] ?? ''} onChange={(e) => setRole(role, e.target.value)}>
                <option value="">Aucune</option>
                {table.headers.map((h, i) => <option key={i} value={i}>{h}</option>)}
              </select>
            </Field>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-2 text-lg font-bold">2. Précise le reste</h2>
        <div className="carte space-y-3 p-4">
          {mapping.amount !== undefined && (
            <Field label="Les montants sont">
              <select className="champ" value={sign} onChange={(e) => setSign(e.target.value as SignMode)}>
                <option value="signed">négatifs pour les dépenses</option>
                <option value="expense">tous des dépenses</option>
                <option value="income">tous des revenus</option>
              </select>
            </Field>
          )}
          {(['expense', 'income'] as const).map((type) => (
            <Field key={type} label={type === 'expense' ? 'Dépenses sans catégorie reconnue' : 'Revenus sans catégorie reconnue'}>
              <select className="champ" value={fallback[type]} onChange={(e) => setFallback({ ...fallback, [type]: e.target.value })}>
                {categories.filter((c) => c.type === type).map((c) => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}
              </select>
            </Field>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-2 text-lg font-bold">3. Contrôle l’aperçu</h2>
        {!usable && <p role="alert" className="rounded-2xl bg-creux p-4 font-semibold text-alerte">Choisis la colonne de la date et celle du montant (ou du débit et du crédit).</p>}
        {result && (
          <>
            <ul className="carte divide-y divide-trait" aria-label="Aperçu des premières lignes">
              {preview.map(({ line, entry, reason }) => (
                <li key={line} className="ligne">
                  {entry ? (
                    <>
                      <CategoryIcon category={byId.get(entry.categoryId) ?? { icon: '❔', color: '#7a809c' }} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{entry.note ?? byId.get(entry.categoryId)?.name}</span>
                        <span className="block text-sm text-doux">{dayNumeric(entry.date)}</span>
                      </span>
                      <span className={entry.type === 'income' ? 'font-semibold whitespace-nowrap text-ok' : 'font-semibold whitespace-nowrap'}>
                        {entry.type === 'income' ? '+' : '−'}{formatCents(entry.amountCents)}
                      </span>
                    </>
                  ) : (
                    <span className="text-sm text-doux">Ligne {line} ignorée : {reason}</span>
                  )}
                </li>
              ))}
            </ul>
            <p className="mt-2 px-1 text-sm text-doux">
              {table.rows.length > 10 && 'Les 10 premières lignes sont affichées. '}
              {plural(result.ignored.length, 'ligne sera ignorée', 'lignes seront ignorées')}.
            </p>
            <IgnoredList ignored={result.ignored} />
          </>
        )}
      </section>

      <div className="flex flex-col gap-2">
        <button className="btn-principal" disabled={!result || result.accepted.length === 0 || props.busy} onClick={() => result && props.onImport(result)}>
          {result ? `Importer ${plural(result.accepted.length, 'ligne')}` : 'Importer'}
        </button>
        <button className="btn-second" onClick={props.onCancel}>Choisir un autre fichier</button>
      </div>
    </div>
  );
}

function IgnoredList({ ignored, open = false }: { ignored: ImportResult['ignored']; open?: boolean }) {
  if (ignored.length === 0) return null;
  return (
    <details open={open} className="carte mt-2 px-4">
      <summary className="min-h-12 content-center font-semibold">Voir les lignes ignorées</summary>
      <ul className="space-y-1 pb-4 text-sm text-doux">
        {ignored.slice(0, 200).map((i) => <li key={i.line}>Ligne {i.line} : {i.reason}</li>)}
        {ignored.length > 200 && <li>et {ignored.length - 200} autres</li>}
      </ul>
    </details>
  );
}
