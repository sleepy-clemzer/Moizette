import { useSyncExternalStore } from 'react';

interface InstallPromptEvent extends Event {
  prompt(): Promise<unknown>;
}
let installPrompt: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const setPrompt = (e: InstallPromptEvent | null) => {
  installPrompt = e;
  listeners.forEach((notify) => notify());
};
// Chrome n'émet l'événement qu'une fois, tôt : on l'écoute dès le chargement.
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  setPrompt(e as InstallPromptEvent);
});
addEventListener('appinstalled', () => setPrompt(null));
const subscribe = (notify: () => void) => {
  listeners.add(notify);
  return () => void listeners.delete(notify);
};

export const isInstalled = () =>
  matchMedia('(display-mode: standalone)').matches || ('standalone' in navigator && navigator.standalone === true);

const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

const IPHONE = [
  'Ouvre cette page dans Safari.',
  'Touche Partager (le carré avec une flèche vers le haut). S’il n’est pas visible, touche d’abord le bouton •••.',
  'Choisis « Sur l’écran d’accueil », puis « Ajouter ».',
];
const ANDROID = ['Ouvre cette page dans Chrome.', 'Touche le menu ⋮ en haut à droite.', 'Choisis « Ajouter à l’écran d’accueil », puis « Installer ».'];

export function InstallHelp() {
  const prompt = useSyncExternalStore(subscribe, () => installPrompt);
  const ios = isIOS();
  const guides = [
    { title: 'Sur iPhone', steps: IPHONE, open: ios },
    { title: 'Sur Android', steps: ANDROID, open: !ios },
  ].sort((a, b) => Number(b.open) - Number(a.open));
  return (
    <div className="space-y-2">
      {prompt && (
        <button className="btn-principal w-full" onClick={() => void prompt.prompt().then(() => setPrompt(null))}>Installer l’application</button>
      )}
      {guides.map((g) => (
        <details key={g.title} open={g.open} className="carte px-4">
          <summary className="min-h-12 content-center font-semibold">{g.title}</summary>
          <ol className="list-decimal space-y-2 pb-4 pl-5">{g.steps.map((s) => <li key={s}>{s}</li>)}</ol>
        </details>
      ))}
    </div>
  );
}
