import { useLiveQuery } from 'dexie-react-hooks';
import { useToast } from '../../components/Toast';
import { setMeta } from '../../db/repo';
import { backupDue, exportBackup } from './backup';

export function BackupReminder() {
  const toast = useToast();
  const due = useLiveQuery(() => backupDue());
  if (!due) return null;
  return (
    <section aria-label="Rappel de sauvegarde" className="carte mb-4 p-4">
      <p className="font-bold">Pense à sauvegarder</p>
      <p className="text-doux">Aucune copie de tes données depuis au moins deux semaines.</p>
      <div className="mt-3 flex gap-2">
        <button className="btn-principal flex-1" onClick={async () => (await exportBackup()) && toast({ message: 'Sauvegarde créée' })}>Sauvegarder</button>
        <button className="btn-second" onClick={() => void setMeta('exportSnoozedAt', Date.now())}>Plus tard</button>
      </div>
    </section>
  );
}
