import { useLiveQuery } from 'dexie-react-hooks';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale/fr';
import { useEffect, useState } from 'react';
import { APP } from '../../../app.config';
import { ConfirmSheet, Sheet } from '../../components/Sheet';
import { useToast } from '../../components/Toast';
import { Screen } from '../../components/ui';
import { db } from '../../db/db';
import { generateRecurring, getMetaNumber } from '../../db/repo';
import { plural, UserError } from '../../lib/utils';
import { exportBackup, parseBackup, restoreBackup, type Backup } from './backup';

export const formatExportDate = (time: number | null) =>
  time === null ? 'jamais' : `le ${format(time, 'd MMMM yyyy', { locale: fr })}`;

export function BackupScreen() {
  const toast = useToast();
  const last = useLiveQuery(async () => ({ at: await getMetaNumber('lastExportAt'), count: await db.transactions.count() }));
  const [pending, setPending] = useState<Backup | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState('');
  const [persisted, setPersisted] = useState<boolean | null>(null);
  useEffect(() => void navigator.storage?.persisted?.().then(setPersisted), []);

  async function save() {
    if (await exportBackup()) toast({ message: 'Sauvegarde créée' });
  }

  async function open(file: File | undefined) {
    if (!file) return;
    setError('');
    try {
      setPending(parseBackup(await file.text()));
    } catch (e) {
      setError(e instanceof UserError ? e.message : 'Impossible de lire ce fichier.');
    }
  }

  async function restore(mode: 'merge' | 'replace') {
    if (!pending) return;
    try {
      await restoreBackup(pending, mode);
      await generateRecurring();
      toast({ message: mode === 'merge' ? 'Sauvegarde fusionnée' : 'Données remplacées' });
    } catch {
      setError('La restauration a échoué : tes données n’ont pas été modifiées.');
    }
    setPending(null);
    setConfirming(false);
  }

  return (
    <Screen title="Sauvegarde" back="#/reglages">
      <div className="space-y-6">
        <section className="carte space-y-3 p-4">
          <h2 className="text-lg font-bold">Sauvegarder</h2>
          <p>Tes données n’existent que sur ce téléphone. Garde une copie dans Fichiers ou iCloud Drive pour les retrouver si tu le perds ou si tu en changes.</p>
          <p className="text-doux">Dernière sauvegarde : {last ? formatExportDate(last.at) : '…'}</p>
          <button className="btn-principal w-full" onClick={() => void save()}>Créer une sauvegarde</button>
        </section>
        <section className="carte space-y-3 p-4">
          <h2 className="text-lg font-bold">Restaurer</h2>
          <p>Choisis un fichier « sauvegarde-{APP.slug} ». Tu décideras ensuite de le fusionner ou de tout remplacer.</p>
          <label className="btn-second w-full cursor-pointer focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-lien">
            Choisir une sauvegarde
            <input type="file" accept=".json,application/json" className="sr-only" onChange={(e) => { void open(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
          {error && <p role="alert" className="font-semibold text-depasse">{error}</p>}
        </section>
        {persisted !== null && (
          <p className="px-1 text-sm text-doux">
            {persisted
              ? 'Ton navigateur protège ces données contre l’effacement automatique.'
              : 'Ton navigateur peut effacer ces données s’il manque de place. Ajoute l’application à l’écran d’accueil et sauvegarde régulièrement.'}
          </p>
        )}
      </div>

      {pending && !confirming && (
        <Sheet label="Restaurer la sauvegarde" onClose={() => setPending(null)}>
          <h2 className="text-xl font-bold">Sauvegarde du {format(new Date(pending.exportedAt), 'd MMMM yyyy', { locale: fr })}</h2>
          <p className="mt-1 text-doux">Elle contient {plural(pending.data.transactions.length, 'opération')}.</p>
          <div className="mt-5 space-y-4">
            <div>
              <button className="btn-principal w-full" onClick={() => void restore('merge')}>Fusionner</button>
              <p className="mt-1 text-sm text-doux">Ajoute ce qui manque, sans rien supprimer sur ce téléphone.</p>
            </div>
            <div>
              <button className="btn-second w-full" onClick={() => setConfirming(true)}>Tout remplacer</button>
              <p className="mt-1 text-sm text-doux">Efface les données de ce téléphone et reprend celles du fichier.</p>
            </div>
            <button className="min-h-12 w-full font-semibold" onClick={() => setPending(null)}>Annuler</button>
          </div>
        </Sheet>
      )}
      {pending && confirming && (
        <ConfirmSheet
          title="Remplacer toutes tes données ?"
          body={<p>{plural(last?.count ?? 0, 'opération')} de ce téléphone {(last?.count ?? 0) > 1 ? 'seront effacées' : 'sera effacée'} et remplacée{(last?.count ?? 0) > 1 && 's'} par {plural(pending.data.transactions.length, 'opération')} du fichier. C’est irréversible.</p>}
          confirmLabel="Effacer et remplacer"
          onConfirm={() => void restore('replace')}
          onClose={() => setConfirming(false)}
          extra={<button className="btn-principal" onClick={() => void save()}>Sauvegarder d’abord mes données</button>}
        />
      )}
    </Screen>
  );
}
