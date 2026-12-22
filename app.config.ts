/**
 * Identité de l'application : le SEUL endroit où changer le nom.
 * L'icône vient de assets/icon.svg (la remplacer, puis lancer `npm run icons`).
 */
export const APP = {
  name: 'Mon Budget',
  shortName: 'Budget',
  description: 'Ton budget du mois, saisi en quelques secondes. Tes données restent sur ton téléphone.',
  /** Couleurs de la barre système, assorties aux fonds de src/index.css. */
  themeLight: '#edf0f7',
  themeDark: '#0d1124',
} as const;
