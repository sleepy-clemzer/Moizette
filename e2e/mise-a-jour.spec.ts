import { createServer, type Server } from 'node:http';
import { readFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { extname, join } from 'node:path';
import { expect, test } from '@playwright/test';
import { add, onboard } from './helpers';

const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
let server: Server;
let release = 1;

test.beforeAll(async () => {
  server = createServer(async (req, res) => {
    const path = new URL(req.url ?? '/', 'http://x').pathname;
    const file = path === '/' ? '/index.html' : path;
    try {
      let body: Buffer | string = await readFile(join('dist', file));
      // Un octet différent dans sw.js : c'est ainsi que le navigateur repère une nouvelle version.
      if (file === '/sw.js') body = `${body.toString()}\n// version ${release}`;
      res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' }).end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise<void>((ready) => server.listen(0, ready));
});
test.afterAll(() => server.close());

test('propose la nouvelle version, puis recharge sans perdre les données', async ({ browser }) => {
  const context = await browser.newContext({ baseURL: `http://localhost:${(server.address() as AddressInfo).port}`, hasTouch: true, viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await onboard(page);
  await add(page, '10', 'Courses');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect(page.getByText('Nouvelle version disponible')).toBeHidden();

  release = 2;
  await page.reload();
  await expect(page.getByText('Nouvelle version disponible')).toBeVisible();
  await Promise.all([page.waitForEvent('load'), page.getByRole('button', { name: 'Recharger' }).click()]);
  await expect(page.getByTestId('reste')).toContainText('10,00');
  await expect(page.getByText('Nouvelle version disponible')).toBeHidden();
  await context.close();
});
