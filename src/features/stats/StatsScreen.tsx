import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { RightIcon } from '../../components/Icons';
import { CategoryIcon, EmptyState, MonthNav, Screen } from '../../components/ui';
import { db } from '../../db/db';
import type { Category } from '../../db/types';
import { monthLabel, monthShort, ofMonth, shiftMonth } from '../../lib/dates';
import { formatCents, formatCentsRound } from '../../lib/money';
import { expensesByCategory, monthlyTotals, pieSlices, type Slice } from './stats';

const percent = new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 0 });

export default function StatsScreen({ month, onMonth, categories }: { month: string; onMonth: (m: string) => void; categories: Category[] }) {
  const data = useLiveQuery(async () => {
    const transactions = await db.transactions.where('date').between(`${shiftMonth(month, -5)}-01`, `${month}-31`, true, true).toArray();
    return {
      slices: expensesByCategory(transactions.filter((t) => t.date.startsWith(month)), categories),
      totals: monthlyTotals(transactions, month),
    };
  }, [month, categories]);

  return (
    <Screen title="Stats">
      <MonthNav month={month} onChange={onMonth} />
      {data && (
        <div className="space-y-6">
          <a href="#/bilan" className="carte ligne justify-between font-semibold">Bilan {ofMonth(month)}<RightIcon className="size-5 text-doux" /></a>
          <section>
            <h2 className="mb-2 text-lg font-bold">Dépenses du mois</h2>
            {data.slices.length > 0 ? <MonthPie key={month} slices={data.slices} /> : (
              <EmptyState icon="📊" title="Aucune dépense ce mois-ci"><p className="text-doux">La répartition apparaîtra dès ta première dépense.</p></EmptyState>
            )}
          </section>
          {data.totals.some((t) => t.expense || t.income) && (
            <section>
              <h2 className="mb-2 text-lg font-bold">Évolution sur 6 mois</h2>
              <SixMonths totals={data.totals} />
            </section>
          )}
        </div>
      )}
    </Screen>
  );
}

function MonthPie({ slices }: { slices: Slice[] }) {
  const [active, setActive] = useState<string | null>(null);
  const total = slices.reduce((s, x) => s + x.cents, 0);
  const pie = pieSlices(slices);
  const shown = pie.find((s) => s.id === active);
  return (
    <div className="carte p-4">
      <div className="relative h-60" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart accessibilityLayer={false}>
            <Pie data={pie} dataKey="cents" nameKey="name" rootTabIndex={-1} innerRadius="66%" outerRadius="100%" startAngle={90} endAngle={-270} stroke="var(--carte)" strokeWidth={2} isAnimationActive={false}
              onClick={(_, i) => pie[i] && setActive(pie[i].id)}
              onMouseEnter={(_, i) => pie[i] && setActive(pie[i].id)}
              onMouseLeave={() => setActive(null)}>
              {pie.map((s) => <Cell key={s.id} fill={s.color} opacity={active && active !== s.id ? 0.35 : 1} style={{ outline: 'none', cursor: 'pointer' }} />)}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="max-w-32 text-sm text-doux">{shown ? shown.name : 'Total'}</span>
          <span className="text-2xl font-extrabold tracking-tight">{formatCents(shown?.cents ?? total)}</span>
          {shown && <span className="text-sm text-doux">{percent.format(shown.cents / total)}</span>}
        </div>
      </div>
      <ul className="mt-4 divide-y divide-trait">
        {slices.map((s) => (
          <li key={s.id} className="flex min-h-12 items-center gap-3 py-1">
            <span aria-hidden="true" className="size-3 shrink-0 rounded-full" style={{ backgroundColor: pie.some((p) => p.id === s.id) ? s.color : '#7a809c' }} />
            <CategoryIcon category={s} className="size-8 text-base" />
            <span className="min-w-0 flex-1 truncate font-semibold">{s.name}</span>
            <span className="text-sm text-doux">{percent.format(s.cents / total)}</span>
            <span className="min-w-20 text-right font-semibold whitespace-nowrap">{formatCents(s.cents)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const SERIES = [
  { key: 'expense', name: 'Dépenses', color: 'var(--serie-depenses)' },
  { key: 'income', name: 'Revenus', color: 'var(--serie-revenus)' },
] as const;

function SixMonths({ totals }: { totals: ReturnType<typeof monthlyTotals> }) {
  const series = SERIES.filter((s) => s.key === 'expense' || totals.some((t) => t.income > 0));
  const axis = { fill: 'var(--doux)', fontSize: 13 };
  return (
    <div className="carte p-4">
      {series.length > 1 && (
        <ul className="mb-3 flex gap-4 text-sm">
          {series.map((s) => <li key={s.key} className="flex items-center gap-1.5"><span aria-hidden="true" className="size-3 rounded-sm" style={{ backgroundColor: s.color }} />{s.name}</li>)}
        </ul>
      )}
      <div className="h-52" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={totals} margin={{ top: 4, right: 0, bottom: 0, left: 0 }} barGap={2} accessibilityLayer={false}>
            <CartesianGrid vertical={false} stroke="var(--trait)" />
            <XAxis dataKey="month" tickFormatter={monthShort} tick={axis} tickLine={false} axisLine={{ stroke: 'var(--trait)' }} interval={0} />
            <YAxis tickFormatter={formatCentsRound} tick={axis} tickLine={false} axisLine={false} width="auto" tickCount={4} />
            <Tooltip
              cursor={{ fill: 'var(--creux)', opacity: 0.6 }}
              isAnimationActive={false}
              content={({ active, payload, label }) =>
                active && payload?.length ? (
                  <div className="rounded-xl bg-foret px-3 py-2 text-sm text-sur-foret shadow-lg">
                    <p className="font-bold">{monthLabel(String(label))}</p>
                    {payload.map((p) => <p key={String(p.dataKey)}>{p.name} : {formatCents(Number(p.value))}</p>)}
                  </div>
                ) : null
              }
            />
            {series.map((s) => <Bar key={s.key} dataKey={s.key} name={s.name} fill={s.color} maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false} />)}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details className="mt-2">
        <summary className="min-h-11 content-center font-semibold text-lien">Voir les chiffres</summary>
        <table className="w-full text-left">
          <thead><tr className="text-sm text-doux"><th className="py-1 font-medium">Mois</th>{series.map((s) => <th key={s.key} className="py-1 text-right font-medium">{s.name}</th>)}</tr></thead>
          <tbody>
            {totals.map((t) => (
              <tr key={t.month} className="border-t border-trait">
                <th scope="row" className="py-2 font-semibold">{monthLabel(t.month)}</th>
                {series.map((s) => <td key={s.key} className="py-2 text-right whitespace-nowrap">{formatCents(t[s.key])}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
