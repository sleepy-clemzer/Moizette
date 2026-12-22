import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect } from 'react';
import { CategoryIcon, EmptyState, MonthNav, Screen } from '../../components/ui';
import { loadMonth, setMeta, transactionsOfMonth } from '../../db/repo';
import type { Category } from '../../db/types';
import { currentMonth, dayShort, monthName, ofMonth, shiftMonth, today } from '../../lib/dates';
import { formatCents } from '../../lib/money';
import { reviewMonth, type CategoryChange, type MonthReview } from '../../lib/review';

const percent = new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 0 });

export function ReviewScreen({ month, onMonth, categories }: { month: string; onMonth: (m: string) => void; categories: Category[] }) {
  const review = useLiveQuery(async () => {
    const [{ summary, transactions }, previous] = await Promise.all([loadMonth(month, categories), transactionsOfMonth(shiftMonth(month, -1))]);
    return { month, ...reviewMonth(month, today(), transactions, previous, categories, summary) };
  }, [month, categories]);
  // Le rappel de l'accueil n'a plus lieu d'être une fois le bilan lu.
  useEffect(() => {
    if (month === shiftMonth(currentMonth(), -1)) void setMeta('reviewSeen', month);
  }, [month]);

  return (
    <Screen title="Bilan du mois" back="#/stats">
      <MonthNav month={month} onChange={onMonth} />
      {review?.month === month && (review.spentCents === 0 && review.incomeCents === 0 ? (
        <EmptyState icon="🗓️" title="Rien à résumer pour ce mois"><p className="text-doux">Le bilan se remplit avec tes opérations.</p></EmptyState>
      ) : <Content review={review} month={month} categories={categories} />)}
    </Screen>
  );
}

function Content({ review, month, categories }: { review: MonthReview; month: string; categories: Category[] }) {
  const previousMonth = shiftMonth(month, -1);
  const { spentCents, incomeCents, previousSpentCents, untilDay } = review;
  const delta = previousSpentCents === null ? null : spentCents - previousSpentCents;
  const share = previousSpentCents && delta ? ` (${percent.format(Math.abs(delta) / previousSpentCents)})` : '';
  const reference = untilDay === null ? `en ${monthName(previousMonth)}` : `au même jour ${ofMonth(previousMonth)}`;
  const byId = new Map(categories.map((c) => [c.id, c]));

  return (
    <div className="space-y-6">
      <section className="rounded-3xl bg-foret p-5 text-sur-foret">
        <p className="text-sur-foret-doux">{untilDay === null ? 'Tu as dépensé' : 'Tu as dépensé jusqu’ici'}</p>
        <p data-testid="bilan-total" className="text-4xl font-extrabold tracking-tight">{formatCents(spentCents)}</p>
        <p className="mt-2">
          {delta === null ? `Rien à comparer en ${monthName(previousMonth)}.`
            : delta === 0 ? `Autant qu’${reference}.`
            : <><strong>{formatCents(Math.abs(delta))} de {delta > 0 ? 'plus' : 'moins'}</strong>{share} qu’{reference}.</>}
        </p>
        {incomeCents > 0 && (
          <p className="mt-1 text-sur-foret-doux">
            {formatCents(incomeCents)} de revenus, {incomeCents >= spentCents ? `soit ${formatCents(incomeCents - spentCents)} non dépensés` : `soit ${formatCents(spentCents - incomeCents)} de moins que tes dépenses`}.
          </p>
        )}
      </section>

      {review.totalBudgets > 0 && (
        <p className="carte p-4">
          <strong>{review.keptBudgets} {review.keptBudgets > 1 ? 'budgets respectés' : 'budget respecté'} sur {review.totalBudgets}</strong>
          {review.keptBudgets === review.totalBudgets && ' : aucun dépassement.'}
        </p>
      )}

      {review.biggest.length > 0 && (
        <section>
          <h2 className="text-lg font-bold">Tes plus grosses dépenses</h2>
          <p className="mb-2 text-sm text-doux">Sans les opérations récurrentes ni l’épargne.</p>
          <ol className="carte divide-y divide-trait">
            {review.biggest.map((t) => {
              const c = byId.get(t.categoryId);
              return (
                <li key={t.id} className="ligne">
                  <CategoryIcon category={c ?? { icon: '❔', color: '#7a809c' }} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{t.note || c?.name}</span>
                    <span className="block truncate text-sm text-doux">{dayShort(t.date)}{t.note && c && `, ${c.name}`}</span>
                  </span>
                  <span className="font-semibold whitespace-nowrap">{formatCents(t.amountCents)}</span>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      <Changes title="Ce qui a augmenté" changes={review.increases} />
      <Changes title="Ce qui a baissé" changes={review.decreases} />
    </div>
  );
}

function Changes({ title, changes }: { title: string; changes: CategoryChange[] }) {
  if (changes.length === 0) return null;
  return (
    <section>
      <h2 className="mb-2 text-lg font-bold">{title}</h2>
      <ul className="carte divide-y divide-trait">
        {changes.map(({ category, cents, deltaCents }) => (
          <li key={category.id} className="ligne">
            <CategoryIcon category={category} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{category.name}</span>
              <span className="block text-sm text-doux">{formatCents(cents)} au total</span>
            </span>
            <span className="font-semibold whitespace-nowrap">{deltaCents > 0 ? '+' : '−'}{formatCents(Math.abs(deltaCents))}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
