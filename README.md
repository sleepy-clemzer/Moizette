# Moizette

Application web de budget personnel, en français, pensée pour l'iPhone. Elle s'installe sur l'écran d'accueil et marche hors ligne.
Toutes les données restent sur l'appareil : ni compte, ni serveur, ni suivi.

## Démarrer

```bash
npm install
npm run dev            # ajouter -- --host pour ouvrir depuis un téléphone du même réseau
```

| Commande | Rôle |
|---|---|
| `npm run build` | Vérifie les types et construit `dist/` |
| `npm run preview` | Sert la version de production, avec les mêmes en-têtes que Vercel |
| `npm test` | Tests unitaires (Vitest) |
| `npm run test:e2e` | Parcours complets dans un navigateur (Playwright, `npx playwright install chromium` la première fois) |

Il faut Node 22 ou plus récent.

## Déployer sur Vercel

1. Sur Vercel : **Add New > Project**, puis importer ce dépôt.
2. Ne rien changer : `vercel.json` contient déjà la configuration. Aucune variable d'environnement n'est nécessaire.
3. **Deploy**. Chaque envoi sur `main` met ensuite l'application à jour ; les personnes qui l'utilisent voient « Nouvelle version disponible ».

Choisir l'adresse définitive avant de la partager : les données sont rattachées à l'adresse du site, en changer repart de zéro (sauf à passer par une sauvegarde).

## S'y retrouver

- `CLAUDE.md` : produit, règles et modèle de données. `.claude/skills/budget-domain` : règles métier.
- `app.config.ts` : nom et couleurs système. `src/index.css` : palette. `public/icons` et `assets/logo` : icônes et logo.
- `src/db` : base locale (Dexie) et migrations. `src/features` : un dossier par écran. `src/lib` : montants, dates, calculs, lecture des fichiers.
- `vendor` : SheetJS (lecture d'Excel), version corrigée publiée par l'éditeur ; celle de npm est ancienne et vulnérable.
- `samples` : fichiers d'exemple pour tester l'import.

## Confidentialité

La politique de sécurité (CSP, dans `vercel.json`) interdit à la page de contacter un autre serveur. Les tests E2E échouent si une requête sort de l'application.
