import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { SearchIcon } from '../../components/Icons';
import { CategoryIcon, EmptyState, Screen } from '../../components/ui';
import { db } from '../../db/db';
import type { Category } from '../../db/types';
import { dayLabel, today } from '../../lib/dates';
import { formatCents } from '../../lib/money';
import { plural } from '../../lib/utils';
import { EntrySheet } from './EntrySheet';
import { filterTransactions, groupByDay, takeDays } from './group';

const PAGE = 100;

export function History({ categories, initialCategory = '', onAdd }: { categories: Category[]; initialCategory?: string; onAdd: () => void }) {
  const [query, setQuery] = useState('');
  const [categoryId, setCategoryId] = useState(initialCategory);
  const [limit, setLimit] = useState(PAGE);
  const [editing, setEditing] = useState<string | null>(null);
  const all = useLiveQuery(() => db.transactions.orderBy('date').reverse().toArray());
  const byId = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const found = useMemo(() => filterTransactions(all ?? [], byId, query, categoryId), [all, byId, query, categoryId]);
  const groups = useMemo(() => takeDays(groupByDay(found), limit), [found, limit]);
  const shown = groups.reduce((n, g) => n + g.items.length, 0);
  const edited = all?.find((t) => t.id === editing);
  const filtering = query.trim() !== '' || categoryId !== '';
  const now = today();

  return (
    <Screen title="Historique">
      {all && all.length === 0 && (
        <EmptyState icon="📖" title="Rien à afficher pour l’instant">
          <p className="text-doux">Tes dépenses et tes revenus apparaîtront ici, jour par jour.</p>
          <button className="btn-principal" onClick={onAdd}>Ajouter une opération</button>
          <a href="#/reglages/import" className="min-h-11 content-center font-semibold text-lien underline underline-offset-4">
            Importer un fichier CSV ou Excel
          </a>
        </EmptyState>
      )}
      {all && all.length > 0 && (
        <>
          <div className="mb-4 flex gap-2">
            <label className="relative min-w-0 flex-1">
              <span className="sr-only">Rechercher</span>
              <SearchIcon className="pointer-events-none absolute top-3.5 left-3.5 size-5 text-doux" />
              <input type="search" className="champ pl-11" placeholder="Rechercher" value={query} onChange={(e) => { setQuery(e.target.value); setLimit(PAGE); }} />
            </label>
            <select aria-label="Filtrer par catégorie" className="champ w-36! shrink-0" value={categoryId} onChange={(e) => { setCategoryId(e.target.value); setLimit(PAGE); }}>
              <option value="">Toutes</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}
            </select>
          </div>
          {filtering && found.length > 0 && (
            <p className="mb-3 px-1 text-sm text-doux" role="status">
              {plural(found.length, 'opération')}, {formatCents(found.reduce((s, t) => s + (t.type === 'expense' ? t.amountCents : 0), 0))} de dépenses
            </p>
          )}
          {found.length === 0 && (
            <EmptyState icon="🔍" title="Aucune opération trouvée">
              <button className="btn-second" onClick={() => { setQuery(''); setCategoryId(''); }}>Effacer les filtres</button>
            </EmptyState>
          )}
          {groups.map((g) => (
            <section key={g.day} className="mb-4">
              <h2 className="mb-1.5 flex justify-between px-1 text-sm">
                <span className="font-bold">{dayLabel(g.day)}{g.day > now && <span className="font-medium text-doux"> (à venir)</span>}</span>
                {g.items.length > 1 && <span className="text-doux">{formatCents(g.netCents)}</span>}
              </h2>
              <ul className="carte divide-y divide-trait">
                {g.items.map((t) => {
                  const c = byId.get(t.categoryId);
                  const name = c?.name ?? 'Sans catégorie';
                  return (
                    <li key={t.id}>
                      <button className="ligne" onClick={() => setEditing(t.id)}>
                        <CategoryIcon category={c ?? { icon: '❔', color: '#7a809c' }} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold">{t.note || name}</span>
                          {(t.note || t.recurringId || t.goalId) && (
                            <span className="block truncate text-sm text-doux">{name}{t.recurringId && ', chaque mois'}{t.goalId && ', objectif'}</span>
                          )}
                        </span>
                        <span className={t.type === 'income' ? 'font-semibold whitespace-nowrap text-ok' : 'font-semibold whitespace-nowrap'}>
                          {t.type === 'income' ? '+' : '−'}{formatCents(t.amountCents)}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
          {found.length > shown && (
            <button className="btn-second w-full" onClick={() => setLimit((n) => n + PAGE)}>Afficher la suite ({found.length - shown})</button>
          )}
        </>
      )}
      {edited && <EntrySheet key={edited.id} transaction={edited} categories={categories} onClose={() => setEditing(null)} />}
    </Screen>
  );
}
