import { useLiveQuery } from 'dexie-react-hooks';
import type { ReactNode } from 'react';
import { useToast } from '../../components/Toast';
import { CategoryIcon, EmptyState, MonthNav, Screen } from '../../components/ui';
import { budgetsOfMonth, transactionsOfMonth } from '../../db/repo';
import type { Category } from '../../db/types';
import { perDayCents, summarizeMonth, type CategoryLine, type MonthSummary } from '../../lib/budget';
import { currentMonth, daysInMonth, ofMonth, shiftMonth, today } from '../../lib/dates';
import { formatCents } from '../../lib/money';
import { APP } from '../../../app.config';
import { copyWithUndo } from '../budget/copyWithUndo';
import { CategoryBar, MonthRuler } from './MonthBar';

interface Props {
  month: string;
  onMonth: (month: string) => void;
  categories: Category[];
  onAdd: () => void;
  banner?: ReactNode;
}

export function Dashboard({ month, onMonth, categories, onAdd, banner }: Props) {
  const toast = useToast();
  const data = useLiveQuery(async () => {
    const [budgets, transactions, previous] = await Promise.all([
      budgetsOfMonth(month),
      transactionsOfMonth(month),
      budgetsOfMonth(shiftMonth(month, -1)),
    ]);
    return { month, summary: summarizeMonth(categories, budgets, transactions), hasPrevious: previous.length > 0 };
  }, [month, categories]);

  const day = month === currentMonth() ? Number(today().slice(8)) : null;
  const days = daysInMonth(month);

  return (
    <Screen title={APP.name} logo>
      {banner}
      <MonthNav month={month} onChange={onMonth} />
      {data && (
        <>
          <Hero summary={data.summary} month={month} day={day} days={days} />
          {data.summary.plannedCents === 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {data.hasPrevious && (
                <button className="btn-principal flex-1" onClick={() => void copyWithUndo(month, toast)}>
                  Copier le budget {ofMonth(shiftMonth(month, -1))}
                </button>
              )}
              <a href="#/budget" className={data.hasPrevious ? 'btn-second flex-1' : 'btn-principal flex-1'}>Définir mon budget</a>
            </div>
          )}
          <section className="mt-6">
            {data.summary.lines.length > 0 ? (
              <>
                <h2 className="mb-2 text-lg font-bold">Par catégorie</h2>
                <ul className="carte divide-y divide-trait">
                  {data.summary.lines.map((line) => (
                    <Line key={line.category.id} line={line} today={day === null ? null : day / days} />
                  ))}
                </ul>
                {day !== null && data.summary.plannedCents > 0 && (
                  <p className="mt-2 px-1 text-sm text-doux">Le trait vertical indique où tu en es dans le mois.</p>
                )}
              </>
            ) : (
              <EmptyState icon="🧾" title="Aucune dépense ce mois-ci">
                <p className="text-doux">Saisis un montant, choisis une catégorie, c’est enregistré.</p>
                <button className="btn-second" onClick={onAdd}>Ajouter une dépense</button>
              </EmptyState>
            )}
          </section>
        </>
      )}
    </Screen>
  );
}

function Hero({ summary, month, day, days }: { summary: MonthSummary; month: string; day: number | null; days: number }) {
  const { plannedCents, spentCents, remainingCents, incomeCents } = summary;
  const hasBudget = plannedCents > 0;
  const over = remainingCents < 0;
  const past = month < currentMonth();
  const title = !hasBudget ? 'Dépensé' : over ? 'Budget dépassé de' : past ? 'Il restait' : 'Il te reste';
  const perDay = day === null ? 0 : perDayCents(remainingCents, day, days);

  return (
    <section data-tour="reste" aria-label="Résumé du mois" className="rounded-3xl bg-foret p-5 text-sur-foret">
      <p className="text-sur-foret-doux">{title}</p>
      <p data-testid="reste" className="mb-4 text-[clamp(2.25rem,13vw,3.5rem)] leading-tight font-extrabold tracking-tight whitespace-nowrap">
        {formatCents(hasBudget ? Math.abs(remainingCents) : spentCents)}
      </p>
      <MonthRuler spent={spentCents} planned={plannedCents} days={days} day={day} />
      <div className="mt-3 space-y-0.5 text-sur-foret-doux">
        {hasBudget ? (
          <p>{formatCents(spentCents)} dépensés sur {formatCents(plannedCents)}</p>
        ) : (
          <p>Aucun budget défini pour ce mois.</p>
        )}
        {hasBudget && perDay > 0 && (
          <p><strong className="font-semibold text-noisette">{formatCents(perDay)} par jour</strong> jusqu’au {days}</p>
        )}
        {incomeCents > 0 && <p>{formatCents(incomeCents)} de revenus</p>}
      </div>
    </section>
  );
}

function Line({ line, today }: { line: CategoryLine; today: number | null }) {
  const { category, plannedCents, spentCents, remainingCents, status } = line;
  const text = {
    ok: `Reste ${formatCents(remainingCents)}`,
    warning: remainingCents === 0 ? 'Budget atteint' : `Reste ${formatCents(remainingCents)}`,
    over: `Dépassé de ${formatCents(-remainingCents)}`,
    none: 'Sans budget',
  }[status];
  const color = { ok: 'text-ok', warning: 'text-alerte', over: 'text-depasse', none: 'text-doux' }[status];
  return (
    <li>
      <a href={`#/historique/${encodeURIComponent(category.id)}`} data-status={status} className="ligne py-3">
        <CategoryIcon category={category} />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className="truncate font-semibold">{category.name}</span>
            <span className={`shrink-0 text-sm font-semibold ${color}`}>{text}</span>
          </span>
          {plannedCents > 0 && <CategoryBar spent={spentCents} planned={plannedCents} status={status} today={today} />}
          <span className="block text-sm text-doux">
            {plannedCents > 0 ? `${formatCents(spentCents)} sur ${formatCents(plannedCents)}` : `${formatCents(spentCents)} dépensés`}
          </span>
        </span>
      </a>
    </li>
  );
}
