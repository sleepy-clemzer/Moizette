# CLAUDE.md — Appli Budget (local-first)

> Ce fichier est lu automatiquement par Claude Code à chaque session.
> Il décrit le produit, la stack, les règles et les skills à utiliser.

## 1. Le produit

Une application web progressive (PWA) de **gestion de budget personnel**, en français, pensée **mobile d'abord** (iPhone en priorité), partagée avec des amis via un lien Vercel.

**Principe fondamental : local-first, zéro donnée sensible.**
- Aucune connexion bancaire, aucun backend, aucune base de données distante, aucun compte utilisateur.
- Toutes les données restent sur l'appareil de chaque utilisateur (IndexedDB).
- Chaque ami qui ouvre le lien a ses propres données, isolées sur son téléphone.
- Aucun tracking, aucun analytics, aucune requête réseau sortante avec des données utilisateur.

**Promesse utilisateur :** « Je saisis ou j'importe mon budget en quelques secondes, je vois immédiatement combien il me reste, et mes données ne quittent jamais mon téléphone. »

## 2. Stack technique (ne pas en dévier sans me demander)

- Vite + React 18 + TypeScript (strict)
- Tailwind CSS (+ composants shadcn/ui si utile)
- Dexie.js (IndexedDB) + `dexie-react-hooks` (`useLiveQuery`)
- vite-plugin-pwa (Workbox) : installable, hors ligne
- Recharts pour les graphiques
- Papa Parse (CSV) + SheetJS/xlsx (Excel) pour l'import
- Zod pour valider toutes les données importées
- date-fns (locale `fr`)
- driver.js pour la visite guidée (chargé à la demande)
- Vitest + Testing Library pour les tests unitaires, Playwright pour les tests E2E
- Déploiement : Vercel (plan Hobby), build statique

## 3. Modèle de données (Dexie)

```ts
// Montants TOUJOURS en centimes (entiers). Jamais de float.
interface Category {
  id: string;            // uuid
  name: string;          // "Courses"
  icon: string;          // emoji "🛒"
  color: string;         // hex
  type: 'expense' | 'income';
  archived: boolean;
  order: number;
  rolloverFrom?: string; // premier mois dont le reste passe au suivant (v3)
}

interface Budget {
  id: string;
  month: string;         // "2026-12" (YYYY-MM)
  categoryId: string;
  plannedCents: number;  // montant prévu
}

interface Transaction {
  id: string;
  date: string;          // ISO "2026-12-22"
  amountCents: number;   // toujours positif ; le sens vient de type
  type: 'expense' | 'income';
  categoryId: string;
  note?: string;
  recurringId?: string;  // si générée par une récurrence
  goalId?: string;       // versement vers un objectif (v3)
  createdAt: number;
  updatedAt: number;
}

interface Recurring {
  id: string;
  label: string;         // "Loyer", "Netflix", "Salaire"
  amountCents: number;
  type: 'expense' | 'income';
  categoryId: string;
  dayOfMonth: number;    // 1–28
  active: boolean;
}

interface RecurringRun {   // v2 : récurrence déjà traitée pour un mois
  id: string;            // `recurringId:YYYY-MM`
  recurringId: string;
  month: string;
}

interface Goal {           // v3
  id: string;
  name: string;
  icon: string;
  targetCents: number;
  initialCents: number;  // déjà de côté avant le suivi
  targetMonth?: string;  // "2027-07"
  createdAt: number;
}

interface Meta {
  key: string;           // "lastExportAt", "onboardingDone", "schemaVersion"…
  value: unknown;
}
```

- Le schéma Dexie est **versionné** (`db.version(n).stores(...).upgrade(...)`).
  Toute modification du modèle = nouvelle version + migration. Ne jamais casser les données existantes des utilisateurs.

## 4. Fonctionnalités (MVP)

1. **Onboarding** (1er lancement) : explication « tes données restent sur ton téléphone », instructions « Ajouter à l'écran d'accueil » (iOS + Android), choix des catégories par défaut.
2. **Ajout rapide** : bouton flottant → montant (clavier numérique), catégorie (grille d'emojis), date (aujourd'hui par défaut), note optionnelle. Objectif : **moins de 5 secondes** pour saisir une dépense.
3. **Sauvegarde automatique** à chaque saisie (IndexedDB), aucun bouton « Enregistrer ».
4. **Tableau de bord du mois** : reste à dépenser global, barres de progression par catégorie (vert < 80 %, orange 80–100 %, rouge > 100 %), navigation mois précédent / suivant.
5. **Budget mensuel** : définir un montant par catégorie ; bouton « Copier le budget du mois dernier ».
6. **Récurrences** : loyer, abonnements, salaire générés automatiquement chaque mois.
7. **Historique** : liste des transactions groupées par jour, recherche, filtre par catégorie, modifier / supprimer (avec « Annuler » pendant 5 s).
8. **Import** CSV / XLSX : détection des colonnes, aperçu, mapping manuel des colonnes, validation Zod, rapport « X lignes importées, Y ignorées (raison) ».
9. **Sauvegarde / restauration** : export JSON complet (avec `schemaVersion`), import JSON (fusion ou remplacement, avec confirmation). Rappel si aucun export depuis 14 jours.
10. **Statistiques** : camembert des dépenses du mois, évolution sur 6 mois.

### Ajouts après le MVP

11. **Visite guidée** au premier lancement, à revoir depuis les réglages.
12. **Reste par jour**, paiements à venir du mois déjà déduits.
13. **Objectifs d'épargne** : montant, échéance, versements (dépenses d'épargne portant un `goalId`).
14. **Bilan du mois** : comparaison au mois précédent (au même jour pour le mois en cours), plus grosses dépenses.
15. **Verrouillage** par code à 4 chiffres, et Face ID ou empreinte via WebAuthn. Il protège des regards, il ne chiffre pas.
16. **Report du mois**, choisi catégorie par catégorie.

## 5. Règles UX / UI

- Mobile-first, pensé pour une main (actions principales en bas de l'écran).
- Respecter les safe areas iPhone (`env(safe-area-inset-*)`), aucun zoom au focus des champs (font-size ≥ 16px).
- Mode sombre automatique (`prefers-color-scheme`).
- Montants formatés avec `Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' })`.
- Accessibilité : contrastes AA, labels sur tous les champs, cibles tactiles ≥ 44px.
- États vides soignés (pas d'écran blanc), retour visuel (toast) à chaque action.
- Design sobre et moderne, PAS l'esthétique générique d'un template.

## 6. Règles de code

- TypeScript strict, aucun `any`.
- Montants : uniquement en centimes, conversion uniquement à l'affichage et à la saisie (helpers dans `src/lib/money.ts`, testés).
- Toute donnée externe (import CSV/XLSX/JSON) passe par un schéma Zod.
- Structure :
  ```
  src/
    db/          # Dexie : schéma, migrations, repositories
    features/    # dashboard, transactions, budget, import, backup, settings
    components/  # composants UI réutilisables
    lib/         # money, dates, csv, utils
  ```
- Tests obligatoires pour : `lib/money`, import CSV, export/import JSON, migrations Dexie, calcul du reste à dépenser.
- Pas de nouvelle dépendance sans justification.
- Petits commits, un par fonctionnalité, messages en français.

## 7. Persistance et fiabilité

- Appeler `navigator.storage.persist()` au premier lancement.
- Afficher la date du dernier export dans les réglages.
- Bannière « Nouvelle version disponible — Recharger » quand le service worker détecte une mise à jour.
- Ne jamais supprimer de données sans confirmation explicite.

## 8. Skills et outils à utiliser

- **frontend-design** : pour tout travail d'interface (direction visuelle, typographie, composants). À charger avant de créer ou refondre un écran.
- **webapp-testing** (Playwright) : pour vérifier les parcours dans un vrai navigateur après chaque fonctionnalité.
- **budget-domain** (skill du projet, dans `.claude/skills/budget-domain/`) : règles métier (centimes, calcul du reste à dépenser, catégories par défaut, format d'export). À respecter partout.
- **security-guidance / revue de code** : passer une revue avant chaque déploiement.
- **MCP Vercel** (si connecté) : vérifier le déploiement et lire les logs de build en cas d'échec.

## 9. Définition de « terminé » pour chaque fonctionnalité

1. Fonctionne sur mobile (viewport 390×844) et en mode hors ligne.
2. Les tests passent (`npm test`), le build passe (`npm run build`), aucun warning TypeScript.
3. Vérifié dans le navigateur avec Playwright.
4. Les données existantes ne sont pas cassées (migration testée si le schéma change).
5. Commit fait.
