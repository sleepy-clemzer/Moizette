import type { ReactNode } from 'react';
import type { Category, EntryType } from '../db/types';
import { currentMonth, monthLabel, shiftMonth } from '../lib/dates';
import { cx } from '../lib/utils';
import { LeftIcon, RightIcon } from './Icons';

export function Screen({ title, logo, back, action, children }: { title: string; logo?: boolean; back?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <main className="mx-auto max-w-lg px-4 pt-[calc(env(safe-area-inset-top)+1rem)] pb-[calc(env(safe-area-inset-bottom)+10.5rem)]">
      <header className="mb-4 flex min-h-11 items-center gap-1">
        {back && (
          <a href={back} aria-label="Retour" className="-ml-3 grid size-11 place-items-center rounded-full">
            <LeftIcon />
          </a>
        )}
        {logo && <img src="/icons/favicon.svg" alt="" className="mr-2 size-9 rounded-xl" />}
        <h1 className="flex-1 text-2xl font-bold tracking-tight">{title}</h1>
        {action}
      </header>
      {children}
    </main>
  );
}

export function MonthNav({ month, onChange }: { month: string; onChange: (month: string) => void }) {
  const now = currentMonth();
  return (
    <div className="mb-3 flex items-center justify-between">
      <button aria-label="Mois précédent" className="-ml-3 grid size-12 place-items-center rounded-full" onClick={() => onChange(shiftMonth(month, -1))}>
        <LeftIcon />
      </button>
      <div className="text-center" aria-live="polite">
        <span className="text-lg font-bold">{monthLabel(month)}</span>
        {month !== now && (
          <button className="ml-1 min-h-11 px-2 text-sm font-semibold text-lien underline underline-offset-4" onClick={() => onChange(now)}>
            Ce mois-ci
          </button>
        )}
      </div>
      <button aria-label="Mois suivant" className="-mr-3 grid size-12 place-items-center rounded-full" onClick={() => onChange(shiftMonth(month, 1))}>
        <RightIcon />
      </button>
    </div>
  );
}

export function CategoryIcon({ category, className = 'size-10 text-xl' }: { category: Pick<Category, 'icon' | 'color'>; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cx('grid shrink-0 place-items-center rounded-2xl', className)}
      style={{ backgroundColor: `color-mix(in srgb, ${category.color} 20%, transparent)` }}
    >
      {category.icon}
    </span>
  );
}

export function EmptyState({ icon, title, children }: { icon: string; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-3xl border-2 border-dashed border-trait px-6 py-10 text-center">
      <span className="text-4xl" aria-hidden="true">{icon}</span>
      <h2 className="text-lg font-bold">{title}</h2>
      {children}
    </div>
  );
}

export function TypeSwitch({ value, onChange }: { value: EntryType; onChange: (type: EntryType) => void }) {
  return (
    <div role="group" aria-label="Type d’opération" className="flex rounded-2xl bg-creux p-1">
      {(['expense', 'income'] as const).map((type) => (
        <button
          key={type}
          type="button"
          aria-pressed={value === type}
          className={cx('min-h-11 flex-1 rounded-xl px-4 font-semibold', value === type ? 'bg-carte text-texte' : 'text-doux')}
          onClick={() => onChange(type)}
        >
          {type === 'expense' ? 'Dépense' : 'Revenu'}
        </button>
      ))}
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block font-semibold">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-sm text-doux">{hint}</span>}
    </label>
  );
}
