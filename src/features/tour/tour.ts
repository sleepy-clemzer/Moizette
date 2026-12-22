import type { DriveStep } from 'driver.js';
import { getMetaFlag, setMeta } from '../../db/repo';

const STEPS: DriveStep[] = [
  {
    element: '[data-tour="reste"]',
    popover: {
      title: 'Ton mois en un coup d’œil',
      description: 'Ici, tu vois combien il te reste à dépenser. La barre montre ce que tu as dépensé, le trait orange marque le jour où on est.',
    },
  },
  {
    element: '[data-tour="ajouter"]',
    popover: {
      title: 'Ajoute une dépense',
      description: 'Écris le montant, puis touche une catégorie : c’est enregistré. Tu as quelques secondes pour annuler.',
    },
  },
  {
    element: '[data-tour="budget"]',
    popover: {
      title: 'Fixe tes limites',
      description: 'Indique combien tu veux dépenser par catégorie. Les barres passent à l’orange à 80 %, puis au rouge si tu dépasses.',
    },
  },
  {
    element: '[data-tour="historique"]',
    popover: {
      title: 'Retrouve et corrige',
      description: 'Toutes tes opérations, jour par jour. Touche une ligne pour la modifier ou la supprimer.',
    },
  },
  {
    element: '[data-tour="stats"]',
    popover: { title: 'Comprends où part l’argent', description: 'La répartition du mois et l’évolution sur 6 mois.' },
  },
  {
    element: '[data-tour="reglages"]',
    popover: {
      title: 'Gagne du temps, reste à l’abri',
      description: 'Ajoute ton loyer et tes abonnements une seule fois, importe un relevé, et surtout crée une sauvegarde : tes données n’existent que sur cet appareil.',
    },
  },
];

let running = false;

/** Attend l'écran d'accueil, même si l'appli doit d'abord y revenir. */
async function waitForHome(): Promise<boolean> {
  for (let i = 0; i < 100; i++) {
    if (STEPS.every((s) => document.querySelector(s.element as string))) return true;
    await new Promise((next) => setTimeout(next, 30));
  }
  return false;
}

export async function startTour() {
  if (running) return;
  running = true;
  location.hash = '#/';
  const [{ driver }, ready] = await Promise.all([import('./driver'), waitForHome()]);
  if (!ready) {
    running = false;
    return;
  }
  scrollTo(0, 0);
  const tour = driver({
    steps: STEPS,
    animate: !matchMedia('(prefers-reduced-motion: reduce)').matches,
    popoverClass: 'visite',
    overlayColor: '#06100c',
    overlayOpacity: 0.65,
    stageRadius: 24,
    stagePadding: 6,
    disableActiveInteraction: true,
    // Un appui à côté fait avancer, pour ne pas perdre la visite par erreur.
    overlayClickBehavior: 'nextStep',
    showProgress: true,
    progressText: '{{current}}/{{total}}',
    nextBtnText: 'Suivant',
    prevBtnText: 'Retour',
    doneBtnText: 'C’est parti',
    closeBtnLabel: 'Passer la visite',
    onPopoverRender: ({ closeButton }) => {
      closeButton.textContent = 'Passer';
    },
    onDestroyed: () => {
      running = false;
      removeEventListener('hashchange', stop);
      void setMeta('tourDone', true);
    },
  });
  // Bouton retour du téléphone : on quitte la visite avec l'écran.
  const stop = () => tour.destroy();
  setTimeout(() => running && addEventListener('hashchange', stop), 0);
  tour.drive();
}

/** Lance la visite une seule fois par appareil. */
export async function startTourOnce() {
  if (!(await getMetaFlag('tourDone'))) await startTour();
}
