import { useLiveQuery } from 'dexie-react-hooks';
import { APP } from '../../../app.config';
import { RightIcon } from '../../components/Icons';
import { Screen } from '../../components/ui';
import { getMetaNumber } from '../../db/repo';
import { formatExportDate } from '../backup/BackupScreen';
import { startTour } from '../tour/tour';
import { getLock } from '../lock/lock';
import { InstallHelp, isInstalled } from '../onboarding/InstallHelp';

export function SettingsScreen() {
  const lastExport = useLiveQuery(async () => ({ at: await getMetaNumber('lastExportAt') }));
  const lock = useLiveQuery(async () => ({ on: (await getLock()) !== null }));
  const links = [
    { href: '#/reglages/recurrences', icon: '🔁', title: 'Récurrences', text: 'Loyer, abonnements, salaire' },
    { href: '#/objectifs', icon: '🌰', title: 'Objectifs d’épargne', text: 'Vacances, cadeau, coup dur' },
    { href: '#/reglages/categories', icon: '🏷️', title: 'Catégories', text: 'Ajouter, renommer, masquer' },
    { href: '#/reglages/import', icon: '📥', title: 'Importer un fichier', text: 'CSV ou Excel' },
    { href: '#/reglages/sauvegarde', icon: '🛟', title: 'Sauvegarde', text: lastExport ? `Dernière sauvegarde : ${formatExportDate(lastExport.at)}` : '…' },
    { href: '#/reglages/verrouillage', icon: '🔒', title: 'Verrouillage', text: lock?.on ? 'Activé' : 'Face ID ou code à l’ouverture' },
  ];
  return (
    <Screen title="Réglages">
      <ul className="carte divide-y divide-trait">
        {links.map((l) => (
          <li key={l.href}>
            <a href={l.href} className="ligne py-3">
              <span aria-hidden="true" className="w-8 text-center text-2xl">{l.icon}</span>
              <span className="min-w-0 flex-1"><span className="block font-semibold">{l.title}</span><span className="block text-sm text-doux">{l.text}</span></span>
              <RightIcon className="size-5 text-doux" />
            </a>
          </li>
        ))}
        <li>
          <button className="ligne py-3" onClick={() => void startTour()}>
            <span aria-hidden="true" className="w-8 text-center text-2xl">🧭</span>
            <span className="min-w-0 flex-1"><span className="block font-semibold">Visite guidée</span><span className="block text-sm text-doux">Revoir comment marche l’application</span></span>
            <RightIcon className="size-5 text-doux" />
          </button>
        </li>
      </ul>
      {!isInstalled() && (
        <section className="mt-6">
          <h2 className="mb-2 text-lg font-bold">Ajouter à l’écran d’accueil</h2>
          <InstallHelp />
        </section>
      )}
      <section className="mt-6 px-1 text-doux">
        <h2 className="mb-1 font-bold text-texte">Tes données restent ici</h2>
        <p>{APP.name} n’a ni compte, ni serveur, ni suivi. Tout ce que tu saisis est enregistré sur ce téléphone et n’en sort que si tu crées une sauvegarde.</p>
      </section>
    </Screen>
  );
}
