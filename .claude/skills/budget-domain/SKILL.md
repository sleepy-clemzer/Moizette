---
name: budget-domain
description: Règles métier de l'appli Budget. À lire dès qu'on touche aux montants, budgets, catégories, récurrences, imports (CSV, Excel, JSON) ou exports.
---

# Règles métier

## Montants
- Toujours des **centimes entiers** (`amountCents`, `plannedCents`), jamais de float.
- `amountCents` est toujours > 0 ; le sens vient de `type` (`expense` | `income`).
- Conversion seulement à la saisie (`parseAmount`) et à l'affichage (`formatCents`), dans `src/lib/money.ts`.
- `parseAmount` travaille sur le texte : virgule ou point décimal, espaces de milliers, signe, parenthèses, €.

## Reste à dépenser (`src/lib/budget.ts`)
- Par catégorie : `prévu + report − dépenses du mois`.
- Global : `somme des prévus et des reports − toutes les dépenses du mois`, **y compris** celles des catégories sans budget.
- Les revenus n'entrent pas dans le calcul.
- Les opérations datées plus tard dans le mois comptent déjà (loyer à venir compris).

- Par jour : reste global divisé par les jours restants, aujourd'hui compris.

## Report (`carriedOver`)
- Calculé à la volée, jamais stocké. Seul `rolloverFrom` (premier mois reporté) est enregistré sur la catégorie.
- De proche en proche : `report = prévu + report précédent − dépensé`, positif ou négatif.
- Un mois sans budget remet le report à zéro. Les mois antérieurs à l'activation ne changent pas.

## Objectifs (`src/lib/goals.ts`)
- Un versement est une dépense de la catégorie Épargne avec un `goalId` : une seule source de vérité, le budget et l'historique suivent.
- Par mois : ce qui manquait au début du mois, divisé par les mois restants (mois en cours compris), arrondi au centime supérieur.

## Seuils (comparaison en entiers)
| Part dépensée | État | Couleur |
|---|---|---|
| < 80 % | `ok` | vert |
| 80 à 100 % inclus | `warning` | orange |
| > 100 % | `over` | rouge |
| pas de budget | `none` | neutre |

La couleur est toujours doublée d'un texte (« Reste 12 € », « Dépassé de 5 € »).

## Catégories par défaut (`src/db/defaults.ts`)
Dépenses : Logement 🏠, Courses 🛒, Transport 🚗, Restaurants 🍔, Loisirs 🎮, Santé 💊, Abonnements 📱, Shopping 🛍️, Épargne 💰, Divers 📦.
Revenus : Salaire 💼, Autres revenus ➕.
- Leurs identifiants sont fixes (`cat-courses`…) pour que la fusion de deux sauvegardes les reconnaisse.
- Une catégorie n'est jamais supprimée, seulement archivée.

## Récurrences
- `dayOfMonth` entre 1 et 28.
- La table `recurringRuns` note chaque couple (récurrence, mois) déjà traité. On ne génère que si ce couple est absent : pas de doublon, et une opération supprimée par l'utilisateur ne revient pas.
- L'opération générée a l'identifiant fixe `rec:<recurringId>:<mois>`.

## Export JSON (`src/features/backup/backup.ts`)
```json
{ "app": "budget-local", "schemaVersion": 3, "exportedAt": "ISO", "data": { "categories": [], "budgets": [], "transactions": [], "recurrings": [], "recurringRuns": [], "goals": [] } }
```
- `app` et le nom de la base ne changent **jamais**, même si l'appli change de nom.
- `meta` n'est pas exportée (verrou compris) : elle décrit l'appareil, pas le budget.
- Import : validation Zod complète **avant** toute écriture, puis une seule transaction Dexie. Une version plus récente que l'appli est refusée, une plus ancienne est migrée.
- Fusion : l'opération au `updatedAt` le plus récent gagne ; pour le reste, l'appareil garde sa version. Remplacement : confirmation obligatoire.

## Import CSV / Excel
- Formats français : `;`, virgule décimale, JJ/MM/AAAA, encodage Windows-1252, colonnes Débit / Crédit.
- Chaque ligne passe par Zod ; une ligne invalide est ignorée avec sa raison, jamais corrigée en silence.
- Une ligne identique à une opération déjà enregistrée (date, montant, sens, libellé) est ignorée comme doublon.

## Schéma Dexie
Toute modification = nouvelle `version(n)` + `upgrade` + test sur des données de la version précédente.
