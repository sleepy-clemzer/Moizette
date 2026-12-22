import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { App } from './App';
import { ToastProvider } from './components/Toast';
import { db } from './db/db';
import { DEFAULT_CATEGORIES } from './db/defaults';
import { finishOnboarding } from './db/repo';
import { today } from './lib/dates';

vi.stubGlobal('scrollTo', () => {});
vi.stubGlobal('matchMedia', () => ({ matches: false }));
vi.mock('./features/tour/tour', () => ({ startTour: vi.fn(), startTourOnce: vi.fn() }));
vi.mock('virtual:pwa-register/react', () => ({ useRegisterSW: () => ({ needRefresh: [false], updateServiceWorker: vi.fn() }) }));

const open = () => render(<ToastProvider><App /></ToastProvider>);

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
  location.hash = '';
});

it('accueille au premier lancement, puis montre le tableau de bord', async () => {
  const user = userEvent.setup();
  open();
  await user.click(await screen.findByRole('button', { name: 'Continuer' }));
  await user.click(screen.getByRole('button', { name: 'Continuer dans le navigateur' }));
  await user.click(screen.getByRole('button', { name: 'Loisirs' }));
  await user.click(screen.getByRole('button', { name: 'Commencer' }));
  expect(await screen.findByText('Aucune dépense ce mois-ci')).toBeInTheDocument();
  expect((await db.categories.get('cat-loisirs'))?.archived).toBe(true);
});

it('enregistre une dépense en choisissant la catégorie, et sait l’annuler', async () => {
  await finishOnboarding(new Set(DEFAULT_CATEGORIES.map((c) => c.id)));
  const user = userEvent.setup();
  open();
  await user.click(await screen.findByRole('button', { name: 'Ajouter une opération' }));
  const sheet = within(screen.getByRole('dialog'));
  await user.click(sheet.getByRole('button', { name: 'Courses' }));
  expect(sheet.getByRole('alert')).toHaveTextContent('Indique d’abord un montant.');
  await user.type(sheet.getByLabelText('Montant en euros'), '12.5');
  await user.click(sheet.getByRole('button', { name: 'Courses' }));
  await waitFor(async () => expect(await db.transactions.toArray()).toMatchObject([{ amountCents: 1250, date: today(), categoryId: 'cat-courses' }]));
  await user.click(await screen.findByRole('button', { name: 'Annuler' }));
  await waitFor(async () => expect(await db.transactions.count()).toBe(0));
});
