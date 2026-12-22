import { useLiveQuery } from 'dexie-react-hooks';
import { CloseIcon } from '../../components/Icons';
import { db } from '../../db/db';
import { setMeta, transactionsOfMonth } from '../../db/repo';
import { currentMonth, ofMonth, shiftMonth, today } from '../../lib/dates';

/** Passé le 10, le bilan reste accessible depuis les statistiques. */
const LAST_DAY = 10;

/** Au début du mois, propose le bilan du mois écoulé, une seule fois. */
export function ReviewReminder({ onOpen }: { onOpen: (month: string) => void }) {
  const month = shiftMonth(currentMonth(), -1);
  const due = useLiveQuery(async () => Number(today().slice(8)) <= LAST_DAY && (await db.meta.get('reviewSeen'))?.value !== month && (await transactionsOfMonth(month)).some((t) => t.type === 'expense'), [month]);
  if (!due) return null;
  return (
    <section aria-label="Bilan disponible" className="carte mb-4 flex items-center gap-2 py-2 pr-2 pl-4">
      <p className="flex-1 font-semibold">Le bilan {ofMonth(month)} est prêt</p>
      <button className="btn-principal min-h-11" onClick={() => onOpen(month)}>Voir</button>
      <button aria-label="Masquer" className="grid size-11 place-items-center" onClick={() => void setMeta('reviewSeen', month)}><CloseIcon className="size-5" /></button>
    </section>
  );
}
