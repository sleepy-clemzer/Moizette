import type { BudgetStatus } from '../../lib/budget';
import { cx } from '../../lib/utils';

const FILL: Record<BudgetStatus, string> = { ok: 'bg-ok', warning: 'bg-alerte', over: 'bg-depasse', none: 'bg-doux' };

/** Barre de dépense d'une catégorie. Le trait vertical marque où on en est du mois. */
export function CategoryBar({ spent, planned, status, today }: { spent: number; planned: number; status: BudgetStatus; today: number | null }) {
  const ratio = planned > 0 ? Math.min(spent / planned, 1) : 0;
  return (
    <div aria-hidden="true" className="relative my-1.5 h-2.5 rounded-full bg-creux">
      <div className={cx('anim-remplit h-full rounded-full', FILL[status])} style={{ width: `${ratio * 100}%` }} />
      {today !== null && <div className="absolute -inset-y-1 w-0.5 rounded-full bg-texte" style={{ left: `${today * 100}%` }} />}
    </div>
  );
}

/** Règle du mois : la dépense au-dessus, un trait par jour en dessous, aujourd'hui surligné. */
export function MonthRuler({ spent, planned, days, day }: { spent: number; planned: number; days: number; day: number | null }) {
  const ratio = planned > 0 ? Math.min(spent / planned, 1) : 0;
  return (
    <div aria-hidden="true">
      <div className="h-4 overflow-hidden rounded-full bg-foret-creux">
        <div className="anim-remplit h-full rounded-full bg-sur-foret" style={{ width: `${ratio * 100}%` }} />
      </div>
      <div className="mt-2 flex h-5 items-start justify-between px-1">
        {Array.from({ length: days }, (_, i) => i + 1).map((d) => (
          <span
            key={d}
            className={cx(
              'rounded-full',
              d === day ? 'h-5 w-1 bg-noisette' : cx('w-0.5 bg-sur-foret-doux/60', d === 1 || d % 5 === 0 ? 'h-3' : 'h-1.5'),
            )}
          />
        ))}
      </div>
    </div>
  );
}
