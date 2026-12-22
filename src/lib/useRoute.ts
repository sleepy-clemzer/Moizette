import { useSyncExternalStore } from 'react';

const subscribe = (notify: () => void) => {
  addEventListener('hashchange', notify);
  return () => removeEventListener('hashchange', notify);
};

/** Route dans le hash (`#/reglages/import`) : le bouton retour marche, sans dépendance. */
export function useRoute(): [tab: string, sub: string | undefined] {
  const hash = useSyncExternalStore(subscribe, () => location.hash);
  const [tab = '', sub] = hash.replace(/^#\//, '').split('/');
  return [tab, sub ? decodeURIComponent(sub) : undefined];
}
