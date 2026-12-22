import { useLiveQuery } from 'dexie-react-hooks';
import { useState, type FormEvent } from 'react';
import { AmountInput } from '../../components/AmountInput';
import { PlusIcon } from '../../components/Icons';
import { ConfirmSheet, Sheet } from '../../components/Sheet';
import { useToast } from '../../components/Toast';
import { EmptyState, Field, Screen } from '../../components/ui';
import { db } from '../../db/db';
import { contribute, deleteGoal, deleteTransaction, saveGoal } from '../../db/repo';
import type { Goal } from '../../db/types';
import { currentMonth, monthLabel, shiftMonth, today } from '../../lib/dates';
import { goalProgress, type GoalProgress } from '../../lib/goals';
import { centsToInput, formatCents, parseAmount } from '../../lib/money';
import { uuid } from '../../lib/utils';

export const useGoals = () =>
  useLiveQuery(async () => {
    const goals = (await db.goals.toArray()).sort((a, b) => a.createdAt - b.createdAt);
    return Promise.all(
      goals.map(async (goal) => ({ goal, progress: goalProgress(goal, await db.transactions.where('goalId').equals(goal.id).toArray(), currentMonth()) })),
    );
  });

type Open = { kind: 'form'; goal?: Goal } | { kind: 'add'; goal: Goal; suggested: number } | { kind: 'delete'; goal: Goal } | null;

export function GoalsScreen() {
  const toast = useToast();
  const items = useGoals();
  const [open, setOpen] = useState<Open>(null);

  return (
    <Screen
      title="Objectifs"
      back="#/budget"
      action={<button aria-label="Ajouter un objectif" className="grid size-11 place-items-center rounded-full bg-noisette text-sur-noisette" onClick={() => setOpen({ kind: 'form' })}><PlusIcon /></button>}
    >
      {items?.length === 0 && (
        <EmptyState icon="🌰" title="Aucun objectif pour l’instant">
          <p className="text-doux">Vacances, cadeau, coup dur : fixe un montant et une date, tu sauras combien mettre de côté chaque mois.</p>
          <button className="btn-principal" onClick={() => setOpen({ kind: 'form' })}>Créer un objectif</button>
        </EmptyState>
      )}
      <ul className="space-y-3">
        {items?.map(({ goal, progress }) => (
          <li key={goal.id} className="carte p-4">
            <button className="w-full text-left" onClick={() => setOpen({ kind: 'form', goal })}>
              <span className="sr-only">Modifier </span>
              <GoalSummary goal={goal} progress={progress} />
            </button>
            {progress.remainingCents > 0 && (
              <button className="btn-second mt-3 w-full" onClick={() => setOpen({ kind: 'add', goal, suggested: progress.thisMonthCents })}>Mettre de côté</button>
            )}
          </li>
        ))}
      </ul>
      {items && items.length > 0 && (
        <p className="mt-3 px-1 text-sm text-doux">Chaque versement compte comme une dépense d’épargne dans ton budget. Tu peux le corriger dans l’historique.</p>
      )}

      {open?.kind === 'form' && <GoalForm initial={open.goal} onClose={() => setOpen(null)} onDelete={(goal) => setOpen({ kind: 'delete', goal })} />}
      {open?.kind === 'add' && <ContributeSheet goal={open.goal} suggested={open.suggested} onClose={() => setOpen(null)} />}
      {open?.kind === 'delete' && (
        <ConfirmSheet
          title={`Supprimer « ${open.goal.name} » ?`}
          body={<p>Le suivi disparaît. Les versements déjà enregistrés restent dans l’historique.</p>}
          confirmLabel="Supprimer l’objectif"
          onClose={() => setOpen(null)}
          onConfirm={async () => {
            await deleteGoal(open.goal.id);
            setOpen(null);
            toast({ message: 'Objectif supprimé' });
          }}
        />
      )}
    </Screen>
  );
}

export function GoalSummary({ goal, progress }: { goal: Goal; progress: GoalProgress }) {
  const { savedCents, remainingCents, monthlyCents, thisMonthCents, late } = progress;
  const hint =
    remainingCents === 0 ? 'Objectif atteint, bravo !'
    : late ? `La date est passée, il manque ${formatCents(remainingCents)}`
    : monthlyCents === null ? `Encore ${formatCents(remainingCents)}`
    : thisMonthCents === 0 ? 'C’est fait pour ce mois-ci'
    : thisMonthCents < monthlyCents ? `Encore ${formatCents(thisMonthCents)} ce mois-ci`
    : `${formatCents(monthlyCents)} par mois`;
  return (
    <span className="flex items-center gap-3">
      <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-2xl bg-creux text-xl">{goal.icon}</span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate font-semibold">{goal.name}</span>
          <span className={`shrink-0 text-sm font-semibold ${late ? 'text-alerte' : remainingCents === 0 ? 'text-ok' : ''}`}>{Math.max(0, Math.min(100, Math.floor((savedCents * 100) / goal.targetCents)))} %</span>
        </span>
        <span aria-hidden="true" className="my-1.5 block h-2.5 overflow-hidden rounded-full bg-creux">
          <span className="anim-remplit block h-full rounded-full bg-ok" style={{ width: `${Math.max(0, Math.min(100, (savedCents * 100) / goal.targetCents))}%` }} />
        </span>
        <span className="block text-sm text-doux">{formatCents(savedCents)} sur {formatCents(goal.targetCents)}{goal.targetMonth && remainingCents > 0 && !late && `, pour ${monthLabel(goal.targetMonth).toLowerCase()}`}</span>
        <span className="block text-sm font-semibold">{hint}</span>
      </span>
    </span>
  );
}

function GoalForm({ initial, onClose, onDelete }: { initial: Goal | undefined; onClose: () => void; onDelete: (g: Goal) => void }) {
  const toast = useToast();
  const [name, setName] = useState(initial?.name ?? '');
  const [icon, setIcon] = useState(initial?.icon ?? '');
  const [target, setTarget] = useState(initial ? centsToInput(initial.targetCents) : '');
  const [saved, setSaved] = useState(initial?.initialCents ? centsToInput(initial.initialCents) : '');
  const [month, setMonth] = useState(initial?.targetMonth ?? '');
  const [error, setError] = useState('');
  const now = currentMonth();
  const months = Array.from({ length: 60 }, (_, i) => shiftMonth(now, i));
  if (month && !months.includes(month)) months.unshift(month);

  const targetCents = parseAmount(target) ?? 0;
  const initialCents = parseAmount(saved) ?? 0;
  const draft: Goal = { id: initial?.id ?? 'x', name, icon, targetCents, initialCents, targetMonth: month || undefined, createdAt: 0 };
  const monthly = !initial && targetCents > 0 ? goalProgress(draft, [], now).monthlyCents : null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setError('Donne un nom à ton objectif, par exemple « Vacances ».');
    if (!targetCents) return setError('Indique le montant à atteindre.');
    await saveGoal({ ...draft, id: initial?.id ?? uuid(), name: name.trim(), icon: icon.trim() || '🌰', createdAt: initial?.createdAt ?? Date.now() });
    onClose();
    toast({ message: initial ? 'Objectif modifié' : 'Objectif créé' });
  }

  return (
    <Sheet label={initial ? 'Modifier l’objectif' : 'Nouvel objectif'} onClose={onClose}>
      <form noValidate className="space-y-4" onSubmit={(e) => void submit(e)}>
        <h2 className="text-xl font-bold">{initial ? 'Modifier l’objectif' : 'Nouvel objectif'}</h2>
        <div className="grid grid-cols-[5rem_1fr] gap-3">
          <Field label="Emoji"><input className="champ text-center" value={icon} maxLength={16} placeholder="🌰" onChange={(e) => setIcon(e.target.value)} /></Field>
          <Field label="Nom"><input className="champ" value={name} maxLength={60} placeholder="Vacances" onChange={(e) => setName(e.target.value)} /></Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="À atteindre (€)"><AmountInput className="champ" placeholder="0" value={target} onValue={setTarget} /></Field>
          <Field label="Déjà de côté (€)"><AmountInput className="champ" placeholder="0" value={saved} onValue={setSaved} /></Field>
        </div>
        <Field label="Pour quand ?">
          <select className="champ" value={month} onChange={(e) => setMonth(e.target.value)}>
            <option value="">Pas de date</option>
            {months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
          </select>
        </Field>
        {monthly !== null && <p role="status" className="rounded-2xl bg-creux p-4">Il faudra mettre <strong>{formatCents(monthly)} par mois</strong> de côté.</p>}
        {error && <p role="alert" className="font-semibold text-depasse">{error}</p>}
        <div className="flex flex-col gap-2">
          <button type="submit" className="btn-principal">{initial ? 'Enregistrer' : 'Créer l’objectif'}</button>
          {initial && <button type="button" className="btn-danger" onClick={() => onDelete(initial)}>Supprimer</button>}
          <button type="button" className="btn-second" onClick={onClose}>Annuler</button>
        </div>
      </form>
    </Sheet>
  );
}

function ContributeSheet({ goal, suggested, onClose }: { goal: Goal; suggested: number; onClose: () => void }) {
  const toast = useToast();
  const [amount, setAmount] = useState(suggested ? centsToInput(suggested) : '');
  const cents = parseAmount(amount);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!cents) return;
    const added = await contribute(goal, cents, today());
    onClose();
    toast({ message: `${formatCents(cents)} de côté pour ${goal.name}`, action: { label: 'Annuler', run: () => deleteTransaction(added.id) } });
  }

  return (
    <Sheet label={`Mettre de côté pour ${goal.name}`} onClose={onClose}>
      <form noValidate className="space-y-4" onSubmit={(e) => void submit(e)}>
        <h2 className="text-xl font-bold">{goal.icon} {goal.name}</h2>
        <Field label="Montant à mettre de côté (€)" hint={suggested ? `${formatCents(suggested)} suffisent pour tenir le rythme ce mois-ci.` : 'L’application note le montant. Le virement, lui, se fait dans ta banque.'}>
          <AmountInput className="champ text-2xl font-bold" data-autofocus placeholder="0" value={amount} onValue={setAmount} />
        </Field>
        <div className="flex flex-col gap-2">
          <button type="submit" className="btn-principal" disabled={!cents}>Mettre de côté</button>
          <button type="button" className="btn-second" onClick={onClose}>Annuler</button>
        </div>
      </form>
    </Sheet>
  );
}
