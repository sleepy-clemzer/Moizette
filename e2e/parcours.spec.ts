import { readFile } from 'node:fs/promises';
import { add, expect, onboard, tab, test, text } from './helpers';

test('saisie rapide : le champ est prêt, un montant et une catégorie suffisent', async ({ page }) => {
  await onboard(page);
  await page.getByRole('button', { name: 'Ajouter une opération' }).tap();
  await expect(page.getByLabel('Montant en euros')).toBeFocused();
  await expect(page.getByLabel('Montant en euros')).toHaveAttribute('inputmode', 'decimal');
  await page.keyboard.type('12,50');
  await page.getByRole('dialog').getByRole('button', { name: 'Courses' }).tap();
  await expect(page.getByRole('status')).toContainText('Courses');
  expect(await text(page, 'reste')).toBe('12,50 €');
  await page.reload();
  expect(await text(page, 'reste')).toBe('12,50 €');
});

test('budget, seuils de couleur et copie du mois dernier', async ({ page }) => {
  await onboard(page);
  await tab(page, 'Budget');
  await page.getByLabel('Budget Courses en euros').fill('100');
  await page.getByLabel('Budget Transport en euros').fill('50');
  await page.getByLabel('Budget Loisirs en euros').fill('20,50');
  await expect(page.getByTestId('total-prevu')).toContainText('170,50');
  await tab(page, 'Accueil');
  await add(page, '79,99', 'Courses');
  await add(page, '40', 'Transport');
  await add(page, '21', 'Loisirs');
  await add(page, '5', 'Santé');
  const status = (name: string) => page.getByRole('main').getByRole('link', { name });
  await expect(status('Courses')).toHaveAttribute('data-status', 'ok');
  await expect(status('Transport')).toHaveAttribute('data-status', 'warning');
  await expect(status('Loisirs')).toHaveAttribute('data-status', 'over');
  await expect(status('Santé')).toHaveAttribute('data-status', 'none');
  expect(await text(page, 'reste')).toBe('24,51 €');

  await page.getByRole('button', { name: 'Mois suivant' }).tap();
  await page.getByRole('button', { name: 'Copier le budget de décembre' }).tap();
  await expect.poll(() => text(page, 'reste')).toBe('170,50 €');
  await page.getByRole('button', { name: 'Annuler' }).tap();
  await expect(page.getByText('Aucun budget défini')).toBeVisible();
});

test('historique : recherche, filtre, modification, suppression et annulation', async ({ page }) => {
  await onboard(page);
  await add(page, '45,90', 'Courses', { note: 'Marché de Noël' });
  await add(page, '9', 'Transport');
  await add(page, '2000', 'Salaire', { income: true });
  await tab(page, 'Historique');
  const rows = page.getByRole('main').locator('li button');
  await expect(rows).toHaveCount(3);
  await page.getByLabel('Rechercher').fill('noel');
  await expect(rows).toHaveCount(1);
  await page.getByLabel('Rechercher').fill('');
  await page.getByLabel('Filtrer par catégorie').selectOption({ label: '🚗 Transport' });
  await expect(rows).toHaveCount(1);

  await rows.first().tap();
  await page.getByLabel('Montant en euros').fill('19');
  await page.getByRole('button', { name: 'Hier' }).tap();
  await page.getByRole('button', { name: 'Terminé' }).tap();
  await expect(rows.first()).toContainText('19,00');
  await expect(page.getByRole('heading', { name: 'Hier' })).toBeVisible();

  await rows.first().tap();
  await page.getByRole('button', { name: 'Supprimer' }).tap();
  await expect(page.getByText('Aucune opération trouvée')).toBeVisible();
  await page.getByRole('button', { name: 'Annuler' }).tap();
  await expect(rows.first()).toContainText('19,00');
});

test('récurrence : créée ce mois-ci, puis au mois suivant, sans doublon', async ({ page }) => {
  await onboard(page);
  await page.goto('/#/reglages/recurrences');
  await page.getByRole('button', { name: 'Ajouter une récurrence' }).last().tap();
  await page.getByLabel('Nom').fill('Loyer');
  await page.getByLabel('Montant (€)').fill('750');
  await page.getByLabel('Jour du mois').selectOption('28');
  await page.getByRole('button', { name: 'Ajouter', exact: true }).tap();
  await expect(page.getByRole('status')).toContainText('Loyer ajouté');
  await page.reload();
  await tab(page, 'Historique');
  await expect(page.getByText('(à venir)')).toBeVisible();
  await expect(page.getByRole('main').locator('li button')).toHaveCount(1);
  await page.clock.setFixedTime(new Date('2027-01-02T09:00:00+01:00'));
  await page.reload();
  await expect(page.getByRole('main').locator('li button')).toHaveCount(2);
});

test('import d’un relevé bancaire et d’un classeur Excel', async ({ page }) => {
  await onboard(page);
  await page.goto('/#/reglages/import');
  await page.getByLabel('Choisir un fichier').setInputFiles('samples/releve-banque.csv');
  await expect(page.getByText('PRLV ÉLECTRICITÉ')).toBeVisible();
  await page.getByRole('button', { name: 'Importer 4 lignes' }).tap();
  await expect(page.getByText('4 lignes importées')).toBeVisible();
  await expect(page.getByText('2 lignes ignorées')).toBeVisible();
  await expect(page.getByText('date illisible (« 31/02/2026 »)')).toBeVisible();

  await page.getByRole('button', { name: 'Importer un autre fichier' }).tap();
  await page.getByLabel('Choisir un fichier').setInputFiles('samples/depenses.xlsx');
  await page.getByRole('button', { name: 'Importer 4 lignes' }).tap();
  await expect(page.getByText('4 lignes importées')).toBeVisible();
  await page.getByRole('button', { name: 'Annuler cet import' }).tap();
  await tab(page, 'Historique');
  await expect(page.getByRole('main').locator('li button')).toHaveCount(4);
});

test('sauvegarde, puis restauration sur un appareil vierge', async ({ page, browser }) => {
  await onboard(page);
  await add(page, '33,33', 'Courses', { note: 'À retrouver' });
  await page.goto('/#/reglages/sauvegarde');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Créer une sauvegarde' }).tap()]);
  expect(download.suggestedFilename()).toBe('sauvegarde-moizette-2026-12-22.json');
  const buffer = await readFile(await download.path());
  await expect(page.getByText('Dernière sauvegarde : le 22 décembre 2026')).toBeVisible();

  const other = await (await browser.newContext()).newPage();
  await onboard(other);
  await add(other, '1', 'Divers');
  await other.goto('/#/reglages/sauvegarde');
  await other.getByLabel('Choisir une sauvegarde').setInputFiles({ name: 'sauvegarde.json', mimeType: 'application/json', buffer });
  await other.getByRole('button', { name: 'Tout remplacer' }).tap();
  await other.getByRole('button', { name: 'Effacer et remplacer' }).tap();
  await expect(other.getByRole('dialog')).toBeHidden();
  await tab(other, 'Historique');
  await expect(other.getByRole('main').locator('li button')).toHaveCount(1);
  await expect(other.getByText('À retrouver')).toBeVisible();
});

test('fonctionne entièrement hors ligne', async ({ page, context }) => {
  await onboard(page);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await add(page, '8,40', 'Restaurants');
  expect(await text(page, 'reste')).toBe('8,40 €');
  await tab(page, 'Stats');
  await expect(page.getByRole('heading', { name: 'Évolution sur 6 mois' })).toBeVisible();
  await page.goto('/#/reglages/import');
  await page.getByLabel('Choisir un fichier').setInputFiles('samples/depenses.xlsx');
  await expect(page.getByRole('button', { name: 'Importer 4 lignes' })).toBeVisible();
});

test('aucun débordement horizontal ni cible trop petite, même sur petit écran', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await onboard(page);
  await add(page, '123456,78', 'Abonnements', { note: 'Une note très longue qui ne doit surtout pas élargir la page entière' });
  for (const route of ['', 'historique', 'budget', 'stats', 'reglages', 'reglages/recurrences', 'reglages/categories', 'reglages/import', 'reglages/sauvegarde', 'reglages/verrouillage', 'objectifs', 'bilan']) {
    await page.goto(`/#/${route}`);
    await page.waitForTimeout(150);
    const issues = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - innerWidth,
      small: [...document.querySelectorAll('button, main a, nav a, select, input:not(.sr-only)')]
        .filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.width < 44 || r.height < 44); })
        .map((e) => e.textContent || e.getAttribute('aria-label')),
      fonts: [...document.querySelectorAll('input, select')].filter((e) => parseFloat(getComputedStyle(e).fontSize) < 16).length,
    }));
    expect({ route, ...issues }).toEqual({ route, overflow: 0, small: [], fonts: 0 });
  }
});
