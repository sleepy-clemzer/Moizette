import { useState } from 'react';
import { Sheet } from '../../components/Sheet';
import { useToast } from '../../components/Toast';
import { setRollover } from '../../db/repo';
import type { Category } from '../../db/types';
import { currentMonth, monthName, ofMonth, shiftMonth } from '../../lib/dates';

/** Choix des catégories dont le reste, ou le dépassement, passe au mois suivant. */
export function RolloverSheet({ categories, onClose }: { categories: Category[]; onClose: () => void }) {
  const toast = useToast();
  const choices = categories.filter((c) => c.type === 'expense' && (!c.archived || c.rolloverFrom));
  const [selected, setSelected] = useState(() => new Set(choices.filter((c) => c.rolloverFrom).map((c) => c.id)));
  const all = selected.size === choices.length;
  const toggle = (id: string) => {
    const next = new Set(selected);
    if (!next.delete(id)) next.add(id);
    setSelected(next);
  };
  const now = currentMonth();

  return (
    <Sheet label="Report du mois" onClose={onClose}>
      <h2 className="text-xl font-bold">Report du mois</h2>
      <p className="mt-2">
        S’il te reste de l’argent dans une catégorie, il s’ajoute au mois suivant. Si tu dépasses, c’est retiré. Le reste {ofMonth(now)} passera
        ainsi en {monthName(shiftMonth(now, 1))}.
      </p>
      <button className="mt-2 min-h-11 font-semibold text-lien underline underline-offset-4" onClick={() => setSelected(all ? new Set() : new Set(choices.map((c) => c.id)))}>
        {all ? 'Tout décocher' : 'Tout cocher'}
      </button>
      <ul className="carte mt-1 divide-y divide-trait">
        {choices.map((c) => (
          <li key={c.id}>
            <label className="ligne">
              <span aria-hidden="true" className="text-xl">{c.icon}</span>
              <span className="min-w-0 flex-1 truncate font-semibold">{c.name}</span>
              <input type="checkbox" className="size-6 accent-foret" checked={selected.has(c.id)} onChange={() => toggle(c.id)} />
            </label>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-col gap-2">
        <button className="btn-principal" onClick={async () => {
          await setRollover(selected, now);
          onClose();
          toast({ message: selected.size > 0 ? 'Report enregistré' : 'Report désactivé' });
        }}>Enregistrer</button>
        <button className="btn-second" onClick={onClose}>Annuler</button>
      </div>
    </Sheet>
  );
}
