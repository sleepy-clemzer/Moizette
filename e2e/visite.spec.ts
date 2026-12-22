import { expect, onboard, tab, test } from './helpers';

const TITLES = ['Ton mois en un coup d’œil', 'Ajoute une dépense', 'Fixe tes limites', 'Retrouve et corrige', 'Comprends où part l’argent', 'Gagne du temps, reste à l’abri'];

test('visite guidée : une seule fois, puis à la demande', async ({ page }) => {
  await onboard(page, { keepTour: true });
  const popover = page.locator('.driver-popover');
  for (const [i, title] of TITLES.entries()) {
    await expect(popover).toContainText(title);
    await expect(popover).toContainText(`${i + 1}/${TITLES.length}`);
    await expect.poll(async () => {
      const box = await popover.boundingBox();
      return box !== null && box.x >= 0 && box.y >= 0 && box.x + box.width <= 390 && box.y + box.height <= 844;
    }).toBe(true);
    await popover.getByRole('button', { name: i === TITLES.length - 1 ? 'C’est parti' : 'Suivant' }).tap();
  }
  await expect(popover).toBeHidden();
  await page.reload();
  await expect(page.getByTestId('reste')).toBeVisible();
  await page.waitForTimeout(500);
  await expect(popover).toBeHidden();

  await tab(page, 'Réglages');
  await page.getByRole('button', { name: 'Visite guidée' }).tap();
  await expect(popover).toContainText(TITLES[0]!);
  await popover.getByRole('button', { name: 'Passer la visite' }).tap();
  await expect(popover).toBeHidden();
  // L'appli répond de nouveau normalement.
  await page.getByRole('button', { name: 'Ajouter une opération' }).tap();
  await expect(page.getByLabel('Montant en euros')).toBeFocused();
});
