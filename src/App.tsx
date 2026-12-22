import { useLiveQuery } from 'dexie-react-hooks';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { BudgetIcon, HomeIcon, ListIcon, PlusIcon, SettingsIcon, StatsIcon } from './components/Icons';
import { useToast } from './components/Toast';
import { UpdateBanner } from './components/UpdateBanner';
import { allCategories, generateRecurring, getMetaFlag } from './db/repo';
import type { Category } from './db/types';
import { BackupReminder } from './features/backup/BackupReminder';
import { BackupScreen } from './features/backup/BackupScreen';
import { BudgetScreen } from './features/budget/BudgetScreen';
import { Dashboard } from './features/dashboard/Dashboard';
import { GoalsScreen } from './features/goals/GoalsScreen';
import { ImportScreen } from './features/import/ImportScreen';
import { LockGate } from './features/lock/LockGate';
import { LockSettings } from './features/lock/LockSettings';
import { isInstalled } from './features/onboarding/InstallHelp';
import { Onboarding } from './features/onboarding/Onboarding';
import { RecurringScreen } from './features/recurring/RecurringScreen';
import { ReviewReminder } from './features/review/ReviewReminder';
import { ReviewScreen } from './features/review/ReviewScreen';
import { CategoriesScreen } from './features/settings/CategoriesScreen';
import { SettingsScreen } from './features/settings/SettingsScreen';
import { startTourOnce } from './features/tour/tour';
import { EntrySheet } from './features/transactions/EntrySheet';
import { History } from './features/transactions/History';
import { currentMonth } from './lib/dates';
import { useRoute } from './lib/useRoute';
import { cx, plural } from './lib/utils';

// Recharts pèse lourd : chargé seulement à l'ouverture des statistiques.
const StatsScreen = lazy(() => import('./features/stats/StatsScreen'));

const TABS = [
  { id: '', label: 'Accueil', Icon: HomeIcon },
  { id: 'historique', label: 'Historique', Icon: ListIcon },
  { id: 'budget', label: 'Budget', Icon: BudgetIcon },
  { id: 'stats', label: 'Stats', Icon: StatsIcon },
  { id: 'reglages', label: 'Réglages', Icon: SettingsIcon },
];

export function App() {
  const state = useLiveQuery(async () => ({ ready: await getMetaFlag('onboardingDone'), categories: await allCategories() }));
  return (
    <>
      <UpdateBanner />
      {state && (state.ready ? <LockGate><Main categories={state.categories} /></LockGate> : <Onboarding />)}
    </>
  );
}

function Main({ categories }: { categories: Category[] }) {
  const toast = useToast();
  const [tab, sub] = useRoute();
  const [month, setMonth] = useState(currentMonth);
  const [adding, setAdding] = useState(false);
  const lastSeen = useRef(currentMonth());

  // Une fois l'appli installée, le navigateur accepte plus volontiers de protéger les données.
  useEffect(() => {
    if (isInstalled()) void navigator.storage?.persist?.();
  }, []);

  useEffect(() => void startTourOnce(), []);

  // Au lancement et à chaque retour au premier plan : récurrences du mois, et passage au nouveau mois.
  useEffect(() => {
    const refresh = async () => {
      if (document.visibilityState !== 'visible') return;
      const now = currentMonth();
      if (now !== lastSeen.current) {
        lastSeen.current = now;
        setMonth(now);
      }
      const created = await generateRecurring(now);
      if (created > 0) toast({ message: plural(created, 'opération récurrente ajoutée', 'opérations récurrentes ajoutées') });
    };
    void refresh();
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, [toast]);

  // Accolades nécessaires : scrollTo renvoie une promesse sur les navigateurs récents.
  useEffect(() => {
    void scrollTo(0, 0);
  }, [tab, sub]);

  // flushSync : le champ doit exister et prendre le focus pendant l'appui, sinon iOS n'ouvre pas le clavier.
  const add = () => flushSync(() => setAdding(true));
  const openReview = (m: string) => {
    setMonth(m);
    location.hash = '#/bilan';
  };
  // Les écrans secondaires gardent leur onglet d'origine actif.
  const activeTab = tab === 'objectifs' ? 'budget' : tab === 'bilan' ? 'stats' : tab;
  const monthProps = { month, onMonth: setMonth, categories };

  return (
    <>
      {tab === 'historique' ? <History key={sub} categories={categories} initialCategory={sub ?? ''} onAdd={add} />
        : tab === 'budget' ? <BudgetScreen {...monthProps} />
        : tab === 'stats' ? <Suspense><StatsScreen {...monthProps} /></Suspense>
        : tab === 'objectifs' ? <GoalsScreen />
        : tab === 'bilan' ? <ReviewScreen {...monthProps} />
        : tab === 'reglages' ? <Settings sub={sub} categories={categories} />
        : <Dashboard {...monthProps} onAdd={add} banner={<><ReviewReminder onOpen={openReview} /><BackupReminder /></>} />}

      {(tab === '' || tab === 'historique' || tab === 'stats') && (
        <button
          data-tour="ajouter"
          aria-label="Ajouter une opération"
          onClick={add}
          className="fixed right-[max(1rem,calc(50vw-15rem))] bottom-[calc(env(safe-area-inset-bottom)+5rem)] z-20 grid size-16 place-items-center rounded-3xl bg-noisette text-sur-noisette shadow-lg transition-transform active:scale-95"
        >
          <PlusIcon className="size-8" />
        </button>
      )}

      <nav aria-label="Navigation principale" className="fixed inset-x-0 bottom-0 z-10 border-t border-trait bg-carte pb-[env(safe-area-inset-bottom)]">
        <ul className="mx-auto flex max-w-lg">
          {TABS.map(({ id, label, Icon }) => (
            <li key={id} className="flex-1">
              <a
                href={`#/${id}`}
                data-tour={id || undefined}
                aria-current={activeTab === id ? 'page' : undefined}
                className={cx('flex min-h-16 flex-col items-center justify-center gap-0.5 text-xs', activeTab === id ? 'font-bold text-texte' : 'font-medium text-doux')}
              >
                <span className={cx('grid h-7 w-12 place-items-center rounded-full', activeTab === id && 'bg-noisette text-sur-noisette')}><Icon className="size-5.5" /></span>
                {label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      {adding && <EntrySheet categories={categories} onClose={() => setAdding(false)} />}
    </>
  );
}

function Settings({ sub, categories }: { sub: string | undefined; categories: Category[] }) {
  switch (sub) {
    case 'recurrences': return <RecurringScreen categories={categories} />;
    case 'categories': return <CategoriesScreen categories={categories} />;
    case 'import': return <ImportScreen categories={categories} />;
    case 'verrouillage': return <LockSettings />;
    case 'sauvegarde': return <BackupScreen />;
    default: return <SettingsScreen />;
  }
}
