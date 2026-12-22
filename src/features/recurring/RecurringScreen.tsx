import { useLiveQuery } from 'dexie-react-hooks';
import { useState, type FormEvent } from 'react';
import { AmountInput } from '../../components/AmountInput';
import { PlusIcon } from '../../components/Icons';
import { ConfirmSheet, Sheet } from '../../components/Sheet';
import { useToast } from '../../components/Toast';
import { CategoryIcon, EmptyState, Field, Screen, TypeSwitch } from '../../components/ui';
import { db } from '../../db/db';
import { deleteRecurring, generateRecurring, saveRecurring } from '../../db/repo';
import type { Category, EntryType, Recurring } from '../../db/types';
import { currentMonth, today } from '../../lib/dates';
import { centsToInput, formatCents, parseAmount } from '../../lib/money';
import { uuid } from '../../lib/utils';

export function RecurringScreen({ categories }: { categories: Category[] }) {
  const toast = useToast();
  const items = useLiveQuery(() => db.recurrings.toArray());
  const [form, setForm] = useState<Recurring | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Recurring | null>(null);
  const byId = new Map(categories.map((c) => [c.id, c]));
  const sorted = [...(items ?? [])].sort((a, b) => a.dayOfMonth - b.dayOfMonth);

  return (
    <Screen
      title="Récurrences"
      back="#/reglages"
      action={<button aria-label="Ajouter une récurrence" className="grid size-11 place-items-center rounded-full bg-noisette text-sur-noisette" onClick={() => setForm('new')}><PlusIcon /></button>}
    >
      {items && items.length === 0 && (
        <EmptyState icon="🔁" title="Aucune récurrence">
          <p className="text-doux">Loyer, abonnements, salaire : ajoute-les une fois, ils seront créés chaque mois.</p>
          <button className="btn-principal" onClick={() => setForm('new')}>Ajouter une récurrence</button>
        </EmptyState>
      )}
      {sorted.length > 0 && (
        <ul className="carte divide-y divide-trait">
          {sorted.map((r) => (
            <li key={r.id}>
              <button className="ligne" onClick={() => setForm(r)}>
                <CategoryIcon category={byId.get(r.categoryId) ?? { icon: '❔', color: '#7a809c' }} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{r.label}</span>
                  <span className="block text-sm text-doux">{r.active ? `Le ${r.dayOfMonth === 1 ? '1er' : r.dayOfMonth} de chaque mois` : 'En pause'}</span>
                </span>
                <span className={r.type === 'income' ? 'font-semibold whitespace-nowrap text-ok' : 'font-semibold whitespace-nowrap'}>
                  {r.type === 'income' ? '+' : '−'}{formatCents(r.amountCents)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {form && (
        <RecurringForm
          initial={form === 'new' ? undefined : form}
          categories={categories}
          onClose={() => setForm(null)}
          onDelete={(r) => { setForm(null); setDeleting(r); }}
        />
      )}
      {deleting && (
        <ConfirmSheet
          title={`Supprimer « ${deleting.label} » ?`}
          body={<p>Plus rien ne sera créé les mois suivants. Les opérations déjà enregistrées restent dans l’historique.</p>}
          confirmLabel="Supprimer la récurrence"
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            await deleteRecurring(deleting.id);
            setDeleting(null);
            toast({ message: 'Récurrence supprimée' });
          }}
        />
      )}
    </Screen>
  );
}

function RecurringForm({ initial, categories, onClose, onDelete }: { initial: Recurring | undefined; categories: Category[]; onClose: () => void; onDelete: (r: Recurring) => void }) {
  const toast = useToast();
  const [type, setType] = useState<EntryType>(initial?.type ?? 'expense');
  const [label, setLabel] = useState(initial?.label ?? '');
  const [amount, setAmount] = useState(initial ? centsToInput(initial.amountCents) : '');
  const [day, setDay] = useState(initial?.dayOfMonth ?? Math.min(Number(today().slice(8)), 28));
  const [chosen, setChosen] = useState(initial?.categoryId ?? '');
  const [active, setActive] = useState(initial?.active ?? true);
  const [thisMonth, setThisMonth] = useState(true);
  const [error, setError] = useState('');
  const choices = categories.filter((c) => c.type === type && (!c.archived || c.id === chosen));
  const categoryId = choices.some((c) => c.id === chosen) ? chosen : (choices[0]?.id ?? '');

  async function submit(e: FormEvent) {
    e.preventDefault();
    const cents = parseAmount(amount);
    if (!label.trim()) return setError('Donne-lui un nom, par exemple « Loyer ».');
    if (!cents) return setError('Indique un montant.');
    if (!categoryId) return setError('Choisis une catégorie.');
    const recurring: Recurring = { id: initial?.id ?? uuid(), label: label.trim(), amountCents: cents, type, categoryId, dayOfMonth: day, active };
    await saveRecurring(recurring, !initial && !thisMonth ? currentMonth() : undefined);
    const created = await generateRecurring();
    onClose();
    toast({ message: created > 0 ? `${recurring.label} ajouté à ce mois-ci` : 'Récurrence enregistrée' });
  }

  return (
    <Sheet label={initial ? 'Modifier la récurrence' : 'Nouvelle récurrence'} onClose={onClose}>
      <form onSubmit={(e) => void submit(e)} noValidate className="space-y-4">
        <h2 className="text-xl font-bold">{initial ? 'Modifier la récurrence' : 'Nouvelle récurrence'}</h2>
        <TypeSwitch value={type} onChange={setType} />
        <Field label="Nom"><input className="champ" value={label} maxLength={100} placeholder={type === 'expense' ? 'Loyer' : 'Salaire'} onChange={(e) => setLabel(e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Montant (€)"><AmountInput className="champ" placeholder="0" value={amount} onValue={setAmount} /></Field>
          <Field label="Jour du mois">
            <select className="champ" value={day} onChange={(e) => setDay(Number(e.target.value))}>
              {Array.from({ length: 28 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
            </select>
          </Field>
        </div>
        <Field label="Catégorie">
          <select className="champ" value={categoryId} onChange={(e) => setChosen(e.target.value)}>
            {choices.map((c) => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}
          </select>
        </Field>
        {initial ? (
          <Check checked={active} onChange={setActive} label="Active" hint="Un changement de montant ou de date s’applique à partir du mois prochain." />
        ) : (
          <Check checked={thisMonth} onChange={setThisMonth} label="L’ajouter aussi à ce mois-ci" hint="Décoche si tu as déjà saisi cette opération." />
        )}
        {error && <p role="alert" className="font-semibold text-depasse">{error}</p>}
        <div className="flex flex-col gap-2">
          <button type="submit" className="btn-principal">{initial ? 'Enregistrer' : 'Ajouter'}</button>
          {initial && <button type="button" className="btn-danger" onClick={() => onDelete(initial)}>Supprimer</button>}
          <button type="button" className="btn-second" onClick={onClose}>Annuler</button>
        </div>
      </form>
    </Sheet>
  );
}

function Check({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint: string }) {
  return (
    <label className="flex min-h-11 items-start gap-3">
      <input type="checkbox" className="mt-0.5 size-6 shrink-0 accent-foret" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span><span className="font-semibold">{label}</span><span className="block text-sm text-doux">{hint}</span></span>
    </label>
  );
}
