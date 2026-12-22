import type { Page } from '@playwright/test';
import { add, expect, onboard, tab, test, text } from './helpers';

const at = (page: Page, iso: string) => page.clock.setFixedTime(new Date(iso));
const typeCode = async (page: Page, code: string) => {
  for (const d of code) await page.getByRole('dialog').last().getByRole('button', { name: d, exact: true }).tap();
};
/** Simule un passage en arrière-plan. */
const setHidden = (page: Page, hidden: boolean) =>
  page.evaluate((h) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);

test('reste par jour, paiements à venir compris', async ({ page }) => {
  await onboard(page);
  await tab(page, 'Budget');
  await page.getByLabel('Budget Logement en euros').fill('800');
  await page.goto('/#/reglages/recurrences');
  await page.getByRole('button', { name: 'Ajouter une récurrence' }).last().tap();
  await page.getByLabel('Nom').fill('Loyer');
  await page.getByLabel('Montant (€)').fill('700');
  await page.getByLabel('Jour du mois').selectOption('28');
  await page.getByRole('button', { name: 'Ajouter', exact: true }).tap();
  await tab(page, 'Accueil');
  // 100 € sur 10 jours, le 22 compris.
  await expect.poll(() => text(page, 'par-jour')).toContain('10,00 € par jour jusqu’au 31');
  await expect(page.getByText('de paiements à venir déjà déduits')).toContainText('700,00');
});

test('objectif d’épargne : création, versement, annulation', async ({ page }) => {
  await onboard(page);
  await page.goto('/#/objectifs');
  await page.getByRole('button', { name: 'Créer un objectif' }).tap();
  await page.getByLabel('Nom').fill('Vacances');
  await page.getByLabel('À atteindre (€)').fill('900');
  await page.getByLabel('Pour quand ?').selectOption('2027-02');
  await expect(page.getByRole('dialog').getByRole('status')).toContainText('300,00');
  await page.getByRole('button', { name: 'Créer l’objectif' }).tap();
  await page.getByRole('button', { name: 'Mettre de côté' }).tap();
  await expect(page.getByLabel(/Montant à mettre de côté/)).toHaveValue('300');
  await page.getByRole('dialog').getByRole('button', { name: 'Mettre de côté' }).tap();
  await expect(page.getByText('C’est fait pour ce mois-ci')).toBeVisible();
  await tab(page, 'Accueil');
  await expect(page.getByRole('heading', { name: 'Objectifs' })).toBeVisible();
  await expect(page.getByText('33 %')).toBeVisible();
  await page.getByRole('button', { name: 'Annuler' }).tap();
  await expect(page.getByText('0 %', { exact: true })).toBeVisible();
});

test('report du mois : le reste de décembre s’ajoute à janvier', async ({ page }) => {
  await onboard(page);
  await tab(page, 'Budget');
  await page.getByLabel('Budget Courses en euros').fill('100');
  await page.getByRole('button', { name: /Report du mois/ }).tap();
  await page.getByRole('dialog').getByRole('checkbox', { name: 'Courses' }).check();
  await page.getByRole('button', { name: 'Enregistrer' }).tap();
  await tab(page, 'Accueil');
  await add(page, '60', 'Courses');
  await at(page, '2027-01-04T10:00:00+01:00');
  await page.reload();
  await expect(page.getByText('Le bilan de décembre est prêt')).toBeVisible();
  await page.getByRole('button', { name: 'Copier le budget de décembre' }).tap();
  await expect.poll(() => text(page, 'reste')).toBe('140,00 €');
  await expect(page.getByText('reportés de décembre')).toBeVisible();
});

test('bilan : comparaison, plus grosses dépenses, rappel lu une fois', async ({ page }) => {
  await at(page, '2026-11-10T10:00:00+01:00');
  await onboard(page);
  await add(page, '50', 'Courses');
  await at(page, '2026-12-15T10:00:00+01:00');
  await page.reload();
  await add(page, '80', 'Loisirs', { note: 'Concert' });
  await at(page, '2027-01-02T10:00:00+01:00');
  await page.reload();
  await page.getByRole('button', { name: 'Voir', exact: true }).tap();
  expect(await text(page, 'bilan-total')).toBe('80,00 €');
  await expect(page.getByText('30,00 € de plus')).toBeVisible();
  await expect(page.getByText('Concert')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Ce qui a baissé' })).toBeVisible();
  await tab(page, 'Accueil');
  await expect(page.getByText('est prêt')).toBeHidden();
});

test('verrouillage : code, retour après absence, Face ID, oubli', async ({ page, context }) => {
  const cdp = await context.newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
  });
  await onboard(page);
  await add(page, '12', 'Courses');
  await page.goto('/#/reglages/verrouillage');
  await page.getByRole('button', { name: 'Créer un code' }).tap();
  await typeCode(page, '1234');
  await expect(page.getByText('Confirme ce code')).toBeVisible();
  await typeCode(page, '1234');
  await expect(page.getByRole('button', { name: 'Changer le code' })).toBeVisible();

  // Rien ne s'affiche avant le bon code.
  await page.reload();
  const locked = page.getByRole('dialog', { name: 'Application verrouillée' });
  await expect(locked).toBeVisible();
  await expect(page.getByRole('navigation')).toHaveCount(0);
  await typeCode(page, '9999');
  await expect(locked.getByRole('alert')).toContainText('pas le bon code');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(locked).toBeVisible();
  await typeCode(page, '1234');
  await expect(locked).toBeHidden();

  // Courte absence : pas de code. Longue absence : verrou, sans perdre la saisie en cours.
  await tab(page, 'Accueil');
  await page.getByRole('button', { name: 'Ajouter une opération' }).tap();
  await page.getByLabel('Montant en euros').fill('45');
  await setHidden(page, true);
  await expect(locked).toBeVisible();
  await at(page, '2026-12-22T18:00:30+01:00');
  await setHidden(page, false);
  await expect(locked).toBeHidden();
  await setHidden(page, true);
  await at(page, '2026-12-22T18:05:00+01:00');
  await setHidden(page, false);
  await expect(locked.getByText('Entre ton code')).toBeVisible();
  await typeCode(page, '1234');
  await expect(page.getByLabel('Montant en euros')).toHaveValue('45');
  await page.getByRole('button', { name: 'Fermer' }).tap();

  // Face ID, avec un capteur simulé.
  await page.goto('/#/reglages/verrouillage');
  await page.getByRole('switch').tap();
  await expect(page.getByRole('switch')).toHaveAttribute('aria-checked', 'true');
  await page.reload();
  await expect(page.getByRole('switch')).toBeVisible();
  await cdp.send('WebAuthn.setUserVerified', { authenticatorId, isUserVerified: false });
  await page.reload();
  await expect(locked).toBeVisible();
  await expect(locked.getByRole('button', { name: /Face ID/ })).toBeVisible();

  await locked.getByRole('button', { name: 'Code oublié ?' }).tap();
  await locked.getByRole('button', { name: 'Tout effacer définitivement' }).tap();
  await expect(page.getByRole('button', { name: 'Continuer' })).toBeVisible();
});
