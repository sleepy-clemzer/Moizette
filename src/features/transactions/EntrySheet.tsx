import { useState } from 'react';
import { AmountInput } from '../../components/AmountInput';
import { CloseIcon } from '../../components/Icons';
import { Sheet } from '../../components/Sheet';
import { useToast } from '../../components/Toast';
import { CategoryIcon, TypeSwitch } from '../../components/ui';
import { addTransaction, deleteTransaction, restoreTransaction, updateTransaction, type NewTransaction } from '../../db/repo';
import type { Category, EntryType, Transaction } from '../../db/types';
import { dayShort, isDay, shiftDay, today } from '../../lib/dates';
import { centsToInput, formatCents, parseAmount } from '../../lib/money';
import { cx } from '../../lib/utils';

interface Props {
  categories: Category[];
  /** Absent : nouvelle opération. */
  transaction?: Transaction;
  onClose: () => void;
}

/**
 * Saisie rapide : un montant, puis un appui sur la catégorie, qui enregistre.
 * En modification, chaque changement est enregistré aussitôt.
 */
export function EntrySheet({ categories, transaction, onClose }: Props) {
  const toast = useToast();
  const [type, setType] = useState<EntryType>(transaction?.type ?? 'expense');
  const [amount, setAmount] = useState(transaction ? centsToInput(transaction.amountCents) : '');
  const [date, setDate] = useState(transaction?.date ?? today());
  const [note, setNote] = useState(transaction?.note ?? '');
  const [categoryId, setCategoryId] = useState(transaction?.categoryId);
  const [missing, setMissing] = useState(0);

  const cents = parseAmount(amount);
  const choices = categories.filter((c) => c.type === type && (!c.archived || c.id === categoryId));
  const save = (patch: Partial<NewTransaction>) => {
    if (transaction) void updateTransaction(transaction.id, patch);
  };

  const changeDate = (day: string) => {
    if (!isDay(day)) return;
    setDate(day);
    save({ date: day });
  };

  async function pick(category: Category) {
    if (transaction) {
      setCategoryId(category.id);
      save({ categoryId: category.id, type });
      return;
    }
    if (!cents) {
      setMissing((n) => n + 1);
      document.getElementById('montant')?.focus();
      return;
    }
    const added = await addTransaction({ type, amountCents: cents, date, categoryId: category.id, note: note.trim() || undefined });
    onClose();
    toast({
      message: `${category.icon} ${category.name} : ${formatCents(cents)}`,
      action: { label: 'Annuler', run: () => deleteTransaction(added.id) },
    });
  }

  async function remove(target: Transaction) {
    const latest = { ...target, type: categoryId ? type : target.type, date, categoryId: categoryId ?? target.categoryId, note: note.trim() || undefined, amountCents: cents || target.amountCents };
    await deleteTransaction(target.id);
    onClose();
    toast({ message: 'Opération supprimée', action: { label: 'Annuler', run: async () => void (await restoreTransaction(latest)) } });
  }

  const days = [
    { label: 'Aujourd’hui', day: today() },
    { label: 'Hier', day: shiftDay(today(), -1) },
  ];
  const otherDay = !days.some((d) => d.day === date);
  const chip = (active: boolean) =>
    cx('flex min-h-11 items-center rounded-full px-4 font-semibold', active ? 'bg-foret text-sur-foret' : 'bg-creux text-texte');

  return (
    <Sheet size="full" label={transaction ? 'Modifier l’opération' : 'Nouvelle opération'} onClose={onClose}>
      <div className="flex items-center gap-2">
        <button aria-label="Fermer" className="-ml-2 grid size-11 place-items-center rounded-full" onClick={onClose}>
          <CloseIcon />
        </button>
        <div className="flex-1">
          <TypeSwitch
            value={type}
            onChange={(next) => {
              setType(next);
              // En modification, le sens change avec la catégorie choisie ensuite.
              setCategoryId(next === transaction?.type ? transaction.categoryId : undefined);
            }}
          />
        </div>
      </div>

      <div key={missing} className={cx('mt-4 flex items-baseline justify-center gap-2 text-[clamp(2.5rem,15vw,3.75rem)] leading-tight font-bold tracking-tight', missing > 0 && 'anim-secoue')}>
        <label htmlFor="montant" className="sr-only">Montant en euros</label>
        {/* Le texte invisible donne au champ la largeur exacte du montant. */}
        <span className="relative inline-block min-w-[0.6em]">
        <span aria-hidden="true" className="invisible whitespace-pre">{amount || '0'}</span>
        <AmountInput
          id="montant"
          data-autofocus={transaction ? undefined : true}
          placeholder="0"
          aria-describedby={missing > 0 && !cents ? 'montant-aide' : undefined}
          value={amount}
          onValue={(text) => {
            setAmount(text);
            const value = parseAmount(text);
            if (value) save({ amountCents: value });
          }}
          className="absolute -inset-x-1 inset-y-0 w-[calc(100%+0.5rem)] bg-transparent px-1 text-center outline-none placeholder:text-doux/60"
        />
        </span>
        <span className="text-4xl text-doux" aria-hidden="true">€</span>
      </div>
      <p id="montant-aide" className="min-h-6 text-center text-sm font-semibold text-depasse" role="alert">
        {missing > 0 && !cents && 'Indique d’abord un montant.'}
      </p>

      <div className="mt-1 flex justify-center gap-2" role="group" aria-label="Date">
        {days.map((d) => (
          <button key={d.day} aria-pressed={date === d.day} className={chip(date === d.day)} onClick={() => changeDate(d.day)}>
            {d.label}
          </button>
        ))}
        <span className={cx(chip(otherDay), 'relative focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-lien')}>
          {otherDay ? dayShort(date) : 'Autre'}
          <input
            type="date"
            aria-label="Choisir une autre date"
            value={date}
            onChange={(e) => changeDate(e.target.value)}
            onClick={(e) => e.currentTarget.showPicker?.()}
            className="absolute inset-0 size-full cursor-pointer opacity-0"
          />
        </span>
      </div>

      <h2 className="mt-4 mb-2 text-sm font-semibold text-doux">
        {transaction ? 'Catégorie' : 'Choisis la catégorie pour enregistrer'}
      </h2>
      <div className="grid grid-cols-4 gap-2">
        {choices.map((c) => (
          <button
            key={c.id}
            aria-pressed={transaction ? c.id === categoryId : undefined}
            onClick={() => void pick(c)}
            className={cx(
              'flex min-h-20 flex-col items-center justify-center gap-1 rounded-2xl bg-carte px-0.5 transition-transform active:scale-95',
              c.id === categoryId && 'ring-3 ring-texte',
            )}
          >
            <CategoryIcon category={c} className="size-9 text-xl" />
            <span className="w-full truncate text-center text-xs leading-tight font-medium tracking-tighter">{c.name}</span>
          </button>
        ))}
      </div>
      {transaction && !categoryId && (
        <p className="mt-2 text-sm font-semibold text-alerte">Choisis une catégorie pour valider le changement de type.</p>
      )}

      <label className="mt-4 block">
        <span className="sr-only">Note</span>
        <input
          className="champ"
          placeholder="Ajouter une note (facultatif)"
          maxLength={200}
          value={note}
          onChange={(e) => {
            setNote(e.target.value);
            save({ note: e.target.value.trim() || undefined });
          }}
        />
      </label>

      {transaction && (
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button className="btn-danger" onClick={() => void remove(transaction)}>Supprimer</button>
          <button className="btn-second" onClick={onClose}>Terminé</button>
        </div>
      )}
    </Sheet>
  );
}
