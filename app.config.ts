/**
 * Identité de l'application : le SEUL endroit où changer le nom.
 * Les icônes sont dans public/icons, leurs sources dans assets/logo.
 */
export const APP = {
  name: 'Moizette',
  shortName: 'Moizette',
  slug: 'moizette',
  description: 'Ton budget du mois, saisi en quelques secondes. Tes données restent sur ton téléphone.',
  /** Couleurs de la barre système, assorties aux fonds de src/index.css. */
  themeLight: '#eef3ef',
  themeDark: '#0c1713',
  /** Fond de l'écran de lancement, celui de l'icône. */
  splash: '#17382d',
} as const;
