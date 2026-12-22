import type { Category } from './types';

type Seed = [id: string, name: string, icon: string, color: string];

const EXPENSES: Seed[] = [
  ['cat-logement', 'Logement', '🏠', '#3d5bd9'],
  ['cat-courses', 'Courses', '🛒', '#0f9a8a'],
  ['cat-transport', 'Transport', '🚗', '#e0662a'],
  ['cat-restaurants', 'Restaurants', '🍔', '#c98a00'],
  ['cat-loisirs', 'Loisirs', '🎮', '#8a5be0'],
  ['cat-sante', 'Santé', '💊', '#d6457f'],
  ['cat-abonnements', 'Abonnements', '📱', '#2f8fd6'],
  ['cat-shopping', 'Shopping', '🛍️', '#b14fc0'],
  ['cat-epargne', 'Épargne', '💰', '#4b9a3c'],
  ['cat-divers', 'Divers', '📦', '#7a809c'],
];

const INCOMES: Seed[] = [
  ['cat-salaire', 'Salaire', '💼', '#0f9a8a'],
  ['cat-autres-revenus', 'Autres revenus', '➕', '#4b9a3c'],
];

const build = (seeds: Seed[], type: Category['type'], offset: number): Category[] =>
  seeds.map(([id, name, icon, color], i) => ({ id, name, icon, color, type, archived: false, order: offset + i }));

export const DEFAULT_CATEGORIES: Category[] = [...build(EXPENSES, 'expense', 0), ...build(INCOMES, 'income', 100)];

export const CATEGORY_COLORS = [...new Set(DEFAULT_CATEGORIES.map((c) => c.color))];
