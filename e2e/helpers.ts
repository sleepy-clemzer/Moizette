import { expect, test as base, type Page } from '@playwright/test';

/** Date figée, et échec si la page écrit une erreur, viole la CSP ou contacte un autre serveur. */
export const test = base.extend<{ guard: void }>({
  guard: [
    async ({ page, context }, use) => {
      const problems: string[] = [];
      page.on('pageerror', (e) => problems.push(`erreur : ${e.message}`));
      page.on('console', (m) => {
        if (m.type() === 'error' && !/ERR_INTERNET_DISCONNECTED/.test(m.text())) problems.push(`console : ${m.text()}`);
      });
      context.on('request', (r) => {
        if (!/^(http:\/\/localhost:4173\/|data:|blob:)/.test(r.url())) problems.push(`requête sortante : ${r.url()}`);
        if (r.method() !== 'GET') problems.push(`envoi de données : ${r.method()} ${r.url()}`);
      });
      await page.clock.setFixedTime(new Date('2026-12-22T18:00:00+01:00'));
      await use();
      expect(problems).toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };

export async function onboard(page: Page, { keepTour = false } = {}) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Continuer' }).tap();
  await page.getByRole('button', { name: 'Continuer dans le navigateur' }).tap();
  await page.getByRole('button', { name: 'Commencer' }).tap();
  await expect(page.getByText('Aucune dépense ce mois-ci')).toBeVisible();
  if (keepTour) return;
  await page.getByRole('button', { name: 'Passer la visite' }).tap();
  await expect(page.locator('.driver-popover')).toBeHidden();
}

export async function add(page: Page, amount: string, category: string, opts: { note?: string; income?: boolean } = {}) {
  await page.getByRole('button', { name: 'Ajouter une opération' }).tap();
  const sheet = page.getByRole('dialog');
  if (opts.income) await sheet.getByRole('button', { name: 'Revenu', exact: true }).tap();
  await sheet.getByLabel('Montant en euros').fill(amount);
  if (opts.note) await sheet.getByLabel('Note').fill(opts.note);
  await sheet.getByRole('button', { name: category }).tap();
  await expect(sheet).toBeHidden();
}

export const tab = (page: Page, name: string) => page.getByRole('navigation').getByRole('link', { name }).tap();

/** Texte sans espaces insécables, pour comparer des montants. */
export const text = async (page: Page, id: string) => (await page.getByTestId(id).innerText()).replace(/\s/g, ' ');
