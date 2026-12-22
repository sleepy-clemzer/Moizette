import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef, useState } from 'react';
import { AmountInput } from '../../components/AmountInput';
import { useToast } from '../../components/Toast';
import { CategoryIcon, MonthNav, Screen } from '../../components/ui';
import { budgetsOfMonth, setBudget, transactionsOfMonth } from '../../db/repo';
import type { Category } from '../../db/types';
import { summarizeMonth } from '../../lib/budget';
import { ofMonth, shiftMonth } from '../../lib/dates';
import { centsToInput, formatCents, parseAmount } from '../../lib/money';
import { copyWithUndo } from './copyWithUndo';

export function BudgetScreen({ month, onMonth, categories }: { month: string; onMonth: (m: string) => void; categories: Category[] }) {
  const toast = useToast();
  const data = useLiveQuery(async () => {
    const [budgets, transactions, previous] = await Promise.all([
      budgetsOfMonth(month),
      transactionsOfMonth(month),
      budgetsOfMonth(shiftMonth(month, -1)),
    ]);
    return {
      month,
      planned: new Map(budgets.map((b) => [b.categoryId, b.plannedCents])),
      summary: summarizeMonth(categories, budgets, transactions),
      hasPrevious: previous.length > 0,
    };
  }, [month, categories]);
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
                />
              ))}
          </ul>
          {!ready.hasPrevious && ready.summary.plannedCents > 0 && (
            <p className="mt-3 px-1 text-sm text-doux">Le mois prochain, tu pourras copier le budget {ofMonth(month)} en un appui.</p>
          )}
        </>
      )}
    </Screen>
  );
}

function BudgetRow({ category, month, planned, spent }: { category: Category; month: string; planned: number; spent: number }) {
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
