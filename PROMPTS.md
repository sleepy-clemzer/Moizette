# PROMPTS.md — Feuille de route pour vibecoder l'appli Budget

Envoie ces prompts **un par un** dans Claude Code, dans l'ordre.
Entre chaque étape : teste sur ton téléphone, puis passe à la suivante.

---

## Étape 0 — Préparer l'environnement (une seule fois)

1. Crée un dossier vide, mets-y `CLAUDE.md`, puis `git init`.
2. Installe les skills et plugins utiles dans Claude Code (les noms peuvent évoluer, vérifie avec `/plugin`) :
   ```
   /plugin marketplace add anthropics/skills
   /plugin marketplace add anthropics/claude-code
   ```
   Puis installe depuis `/plugin` : **frontend-design**, **webapp-testing**, **security-guidance**, **code-review**.
3. Si tu utilises le connecteur Vercel dans Claude Code, connecte-le aussi.

---

## Prompt 1 — Créer le skill métier du projet

```
Lis CLAUDE.md. Utilise le skill skill-creator pour créer un skill de projet
dans .claude/skills/budget-domain/SKILL.md qui contient les règles métier :
- montants en centimes, helpers de conversion et de formatage fr-FR
- calcul du "reste à dépenser" (budget prévu - dépenses du mois, par catégorie et global)
- seuils de couleur (vert < 80 %, orange 80–100 %, rouge > 100 %)
- catégories par défaut avec emoji et couleur (Logement 🏠, Courses 🛒,
  Transport 🚗, Restaurants 🍔, Loisirs 🎮, Santé 💊, Abonnements 📱,
  Shopping 🛍️, Épargne 💰, Divers 📦 ; revenus : Salaire 💼, Autres revenus ➕)
- format d'export JSON (avec schemaVersion) et règles d'import
Le skill doit se déclencher dès qu'on touche aux montants, budgets, imports ou exports.
```

## Prompt 2 — Socle technique

```
Lis CLAUDE.md. Initialise le projet avec exactement la stack indiquée.
Mets en place : la config Tailwind (mode sombre auto), vite-plugin-pwa
(manifest en français, icônes, offline), la base Dexie avec le schéma v1
de la section 3, src/lib/money.ts avec ses tests, et une navigation
par onglets en bas (Accueil, Historique, Budget, Stats, Réglages).
Pas encore de fonctionnalités : juste un socle propre qui build et
dont les tests passent. Fais un plan avant de coder et attends ma validation.
```

## Prompt 3 — Direction visuelle

```
Utilise le skill frontend-design. Propose une direction visuelle pour
l'appli (palette, typographie, style des cartes et des barres de
progression, micro-interactions) : moderne, sobre, rassurante, pas
générique. Applique-la au socle avec un écran d'accueil vide soigné.
Montre-moi le résultat en capture mobile (390×844) via webapp-testing.
```

## Prompt 4 — Ajout rapide + sauvegarde auto

```
Implémente la fonctionnalité 2 et 3 de CLAUDE.md (ajout rapide, sauvegarde
automatique). Objectif : saisir une dépense en moins de 5 secondes au pouce.
Clavier numérique natif, grille de catégories en emojis, date du jour par
défaut, toast de confirmation. Respecte le skill budget-domain.
Ajoute les tests, vérifie le parcours avec Playwright en viewport mobile.
```

## Prompt 5 — Tableau de bord + budget mensuel

```
Implémente les fonctionnalités 4 et 5 : tableau de bord du mois (reste à
dépenser global + barres par catégorie avec les seuils de couleur) et écran
Budget (montant par catégorie, "Copier le budget du mois dernier").
Navigation entre les mois. Teste le calcul du reste à dépenser.
```

## Prompt 6 — Historique

```
Implémente la fonctionnalité 7 : historique groupé par jour, recherche,
filtre par catégorie, modification, suppression avec "Annuler" pendant 5 s.
États vides soignés.
```

## Prompt 7 — Récurrences

```
Implémente la fonctionnalité 6 : récurrences (loyer, abonnements, salaire).
Au lancement de l'appli, génère les transactions récurrentes manquantes
du mois en cours sans jamais créer de doublons (teste ce cas).
Le schéma Dexie change : crée la version 2 avec migration et teste-la
sur des données v1.
```

## Prompt 8 — Import CSV / Excel

```
Implémente la fonctionnalité 8 : import CSV et XLSX. Détection automatique
des colonnes (date, montant, libellé, catégorie), écran de mapping manuel,
aperçu des 10 premières lignes, validation Zod, gestion des formats
français (virgule décimale, dates JJ/MM/AAAA, séparateur ;).
Rapport final : lignes importées / ignorées avec la raison.
Ajoute des fichiers d'exemple dans /samples et des tests pour chacun.
```

## Prompt 9 — Sauvegarde / restauration

```
Implémente la fonctionnalité 9 : export JSON complet et import
(fusion ou remplacement, avec confirmation). Rappel si aucun export
depuis 14 jours. navigator.storage.persist() au premier lancement.
Teste l'aller-retour export → import sans perte de données.
```

## Prompt 10 — Onboarding + statistiques

```
Implémente l'onboarding (fonctionnalité 1) avec les instructions
"Ajouter à l'écran d'accueil" pour iPhone et Android, puis les
statistiques (fonctionnalité 10) avec Recharts.
```

## Prompt 11 — Revue avant mise en ligne

```
Fais une revue complète avant mise en production :
1. Utilise security-guidance / code-review : aucune donnée ne doit
   sortir de l'appareil, aucune requête réseau avec des données utilisateur.
2. Audit Lighthouse (PWA, performance, accessibilité) : vise 90+ partout.
3. Teste avec webapp-testing tous les parcours en mobile et hors ligne.
4. Vérifie la bannière "Nouvelle version disponible".
Donne-moi la liste des problèmes trouvés puis corrige-les.
```

## Prompt 12 — Déploiement Vercel

```
Prépare le déploiement sur Vercel : config SPA (rewrites vers index.html),
en-têtes de cache corrects pour le service worker (sw.js jamais en cache
long), puis déploie. Vérifie que l'appli s'installe et fonctionne hors
ligne depuis l'URL de production.
```

---

## Prompts utiles à tout moment

**Quand quelque chose casse :**
```
Ça ne marche pas : [décris ce que tu vois]. Reproduis le bug avec
Playwright, trouve la cause, corrige-la et ajoute un test pour que
ça ne revienne pas.
```

**Quand le code devient brouillon :**
```
Relis le code de src/features/[nom]. Simplifie sans changer le
comportement, supprime le code mort, vérifie que les tests passent.
```

**Avant chaque nouvelle mise en ligne :**
```
Le schéma Dexie a-t-il changé depuis la dernière version déployée ?
Si oui, vérifie que la migration est testée sur des données de
l'ancienne version. Puis lance build + tests et déploie.
```

**Pour une nouvelle idée :**
```
J'aimerais [idée]. Propose d'abord comment l'intégrer en respectant
CLAUDE.md (local-first, mobile, centimes), avec un plan court.
N'écris pas de code avant ma validation.
```

---

## Conseils pour bien vibecoder

- **Une fonctionnalité par session.** Utilise `/clear` entre deux étapes pour repartir sur un contexte propre ; CLAUDE.md sera relu.
- **Demande toujours un plan d'abord** pour les grosses étapes (Shift+Tab pour le mode plan).
- **Teste sur ton vrai téléphone** après chaque étape (`npm run dev -- --host`, puis l'IP locale).
- **Commit après chaque étape qui marche** : tu peux toujours revenir en arrière.
- **Mets à jour CLAUDE.md** quand tu prends une décision importante, c'est la mémoire du projet.
