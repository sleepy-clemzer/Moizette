import type { useToast } from '../../components/Toast';
import { copyBudget, replaceBudgets } from '../../db/repo';
import { ofMonth, shiftMonth } from '../../lib/dates';

/** Copie le budget du mois précédent ; l'ancien budget du mois peut être rétabli. */
export async function copyWithUndo(month: string, toast: ReturnType<typeof useToast>) {
  const from = shiftMonth(month, -1);
  const previous = await copyBudget(from, month);
  toast({ message: `Budget ${ofMonth(from)} copié`, action: { label: 'Annuler', run: () => replaceBudgets(month, previous) } });
}
