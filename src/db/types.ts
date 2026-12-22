export type EntryType = 'expense' | 'income';

/** Les montants sont TOUJOURS en centimes entiers. */
export interface Category {
  id: string;
  name: string;
  icon: string;
  color: string;
  type: EntryType;
  archived: boolean;
  order: number;
  /** Premier mois (YYYY-MM) dont le reste passe au suivant. Absent : pas de report. */
  rolloverFrom?: string | undefined;
}

export interface Budget {
  /** Identifiant fixe `mois:catégorie` : un seul budget par catégorie et par mois. */
  id: string;
  /** YYYY-MM */
  month: string;
  categoryId: string;
  plannedCents: number;
}

export interface Transaction {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  /** Toujours positif ; le sens vient de `type`. */
  amountCents: number;
  type: EntryType;
  categoryId: string;
  note?: string | undefined;
  recurringId?: string | undefined;
  /** Versement vers un objectif d'épargne. */
  goalId?: string | undefined;
  createdAt: number;
  updatedAt: number;
}

export interface Recurring {
  id: string;
  label: string;
  amountCents: number;
  type: EntryType;
  categoryId: string;
  /** 1 à 28 */
  dayOfMonth: number;
  active: boolean;
}

/** Marque une récurrence comme déjà traitée pour un mois (schéma v2). */
export interface RecurringRun {
  /** `recurringId:YYYY-MM` */
  id: string;
  recurringId: string;
  month: string;
}

/** Objectif d'épargne. Les versements sont des opérations portant son `goalId`. */
export interface Goal {
  id: string;
  name: string;
  icon: string;
  targetCents: number;
  /** Déjà de côté avant de suivre l'objectif ici. */
  initialCents: number;
  /** Dernier mois pour l'atteindre (YYYY-MM), facultatif. */
  targetMonth?: string | undefined;
  createdAt: number;
}

export interface Meta {
  key: string;
  value: unknown;
}
