import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef, useState } from 'react';
import { RightIcon } from '../../components/Icons';
import { AmountInput } from '../../components/AmountInput';
import { useToast } from '../../components/Toast';
import { CategoryIcon, MonthNav, Screen } from '../../components/ui';
import { budgetsOfMonth, loadMonth, setBudget } from '../../db/repo';
import type { Category } from '../../db/types';
import { ofMonth, shiftMonth } from '../../lib/dates';
import { plural } from '../../lib/utils';
import { centsToInput, formatCents, parseAmount } from '../../lib/money';
import { copyWithUndo } from './copyWithUndo';
import { RolloverSheet } from './RolloverSheet';

export function BudgetScreen({ month, onMonth, categories }: { month: string; onMonth: (m: string) => void; categories: Category[] }) {
  const toast = useToast();
  const data = useLiveQuery(async () => {
    const [{ summary, budgets }, previous] = await Promise.all([
      loadMonth(month, categories),
      budgetsOfMonth(shiftMonth(month, -1)),
    ]);
    return {
      month,
      planned: new Map(budgets.map((b) => [b.categoryId, b.plannedCents])),
      summary,
      hasPrevious: previous.length > 0,
    };
  }, [month, categories]);
  const [rollover, setRollover] = useState(false);
  const rolling = categories.filter((c) => c.rolloverFrom).length;
  // Pendant le changement de mois, ne pas montrer (ni modifier) les montants de l'ancien.
  const ready = data?.month === month ? data : null;

  return (
    <Screen title="Budget">
      <MonthNav month={month} onChange={onMonth} />
      {ready && (
        <>
          <section className="rounded-3xl bg-foret p-5 text-sur-foret">
            <p className="text-sur-foret-doux">Prévu pour le mois</p>
            <p data-testid="total-prevu" className="text-4xl font-extrabold tracking-tight">{formatCents(ready.summary.plannedCents)}</p>
            {ready.summary.incomeCents > 0 && (
              <p className="mt-1 text-sur-foret-doux">
                {ready.summary.incomeCents >= ready.summary.plannedCents
                  ? `${formatCents(ready.summary.incomeCents - ready.summary.plannedCents)} de revenus non répartis`
                  : `${formatCents(ready.summary.plannedCents - ready.summary.incomeCents)} de plus que tes revenus`}
              </p>
            )}
          </section>

          {ready.hasPrevious && (
            <button className="btn-second mt-3 w-full" onClick={() => void copyWithUndo(month, toast)}>
              Copier le budget du mois dernier
            </button>
          )}

          <p className="mt-5 mb-2 px-1 text-sm text-doux">
            {ready.summary.plannedCents === 0 ? 'Indique combien tu veux dépenser au plus dans chaque catégorie. ' : ''}
            Chaque montant est enregistré dès que tu l’écris.
          </p>
          <ul className="carte divide-y divide-trait">
            {categories
              .filter((c) => c.type === 'expense' && (!c.archived || ready.planned.has(c.id)))
              .map((c) => (
                <BudgetRow
                  key={`${month}:${c.id}`}
                  category={c}
                  month={month}
                  planned={ready.planned.get(c.id) ?? 0}
                  spent={ready.summary.lines.find((l) => l.category.id === c.id)?.spentCents ?? 0}
                  carried={ready.summary.lines.find((l) => l.category.id === c.id)?.carriedCents ?? 0}
                />
              ))}
          </ul>
          <ul className="carte mt-4 divide-y divide-trait">
            <li>
              <button className="ligne" onClick={() => setRollover(true)}>
                <span className="flex-1"><span className="block font-semibold">Report du mois</span><span className="block text-sm text-doux">{rolling ? `Activé pour ${plural(rolling, 'catégorie')}` : 'Garder ce qui reste pour le mois suivant'}</span></span>
                <RightIcon className="size-5 text-doux" />
              </button>
            </li>
            <li>
              <a href="#/objectifs" className="ligne">
                <span className="flex-1"><span className="block font-semibold">Objectifs d’épargne</span><span className="block text-sm text-doux">Mettre de côté pour un projet</span></span>
                <RightIcon className="size-5 text-doux" />
              </a>
            </li>
          </ul>
          {!ready.hasPrevious && ready.summary.plannedCents > 0 && (
            <p className="mt-3 px-1 text-sm text-doux">Le mois prochain, tu pourras copier le budget {ofMonth(month)} en un appui.</p>
          )}
        </>
      )}
      {rollover && <RolloverSheet categories={categories} onClose={() => setRollover(false)} />}
    </Screen>
  );
}

function BudgetRow({ category, month, planned, spent, carried }: { category: Category; month: string; planned: number; spent: number; carried: number }) {
  const [text, setText] = useState(planned ? centsToInput(planned) : '');
  const focused = useRef(false);
  // Une valeur changée ailleurs (copie du mois dernier) met le champ à jour, sauf en pleine saisie.
  useEffect(() => {
    if (!focused.current) setText(planned ? centsToInput(planned) : '');
  }, [planned]);

  return (
    <li>
      <label className="ligne">
        <CategoryIcon category={category} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{category.name}</span>
          {spent > 0 && <span className="block text-sm text-doux">{formatCents(spent)} dépensés</span>}
          {carried !== 0 && <span className="block text-sm text-doux">Report : {carried > 0 ? '+' : '−'}{formatCents(Math.abs(carried))}</span>}
        </span>
        <AmountInput
          aria-label={`Budget ${category.name} en euros`}
          placeholder="0"
          value={text}
          onFocus={(e) => {
            focused.current = true;
            e.currentTarget.select();
          }}
          onBlur={() => {
            focused.current = false;
            setText(planned ? centsToInput(planned) : '');
          }}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          onValue={(value) => {
            setText(value);
            void setBudget(month, category.id, parseAmount(value) ?? 0);
          }}
          className="h-12 w-28 rounded-2xl border border-trait bg-fond px-3 text-right text-lg font-semibold placeholder:text-doux"
        />
        <span aria-hidden="true" className="text-doux">€</span>
      </label>
    </li>
  );
}
