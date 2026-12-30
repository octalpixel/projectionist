import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { BrowserContext, Disposable } from '@playwright/test';
import { expect, hears, playsOn, speedOf, test } from './toolkit';

const FIXTURES = join(import.meta.dirname, 'fixtures');
const NETFLIX = 'https://www.netflix.com/watch/1';

const serveNetflix = (context: BrowserContext): Promise<Disposable> =>
  context.route('https://www.netflix.com/**', async (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname.endsWith('.mp4')) return route.fulfill({ path: join(FIXTURES, 'media', pathname) });
    return route.fulfill({ contentType: 'text/html', body: await readFile(join(FIXTURES, 'pages/netflix.html'), 'utf8') });
  });

for (const [name, path] of [
  ['hls.js', 'hls.html'],
  ['Shaka', 'shaka.html'],
  ['Video.js', 'videojs.html'],
  ['JW Player', 'jwplayer.html'],
  ['Netflix', null],
] as const) {
  test(`${name}: a chosen track is heard, comes back after a reload, and yields to the player's own menu`, async ({
    context,
    sites,
    play,
    openPopup,
  }) => {
    await serveNetflix(context);
    const page = await context.newPage();
    await page.goto(path ? sites.url(path) : NETFLIX);
    await play(page);
    await hears(page, 440);
    const popup = await openPopup(page);
    const menu = popup.getByLabel('Audio track');
    await expect(menu.locator('option')).toHaveText(['English', 'Spanish']);
    await menu.selectOption({ label: 'Spanish' });
    await expect(popup.getByText('Remembered: Spanish')).toBeVisible();
    await hears(page, 880);
    await page.reload();
    await play(page);
    await hears(page, 880);
    await page.locator('#english').click();
    await hears(page, 440);
    await playsOn(page);
    await hears(page, 440);
  });
}

test('skip on Netflix goes through its player and never writes currentTime', async ({ context, play }) => {
  await serveNetflix(context);
  const page = await context.newPage();
  await page.goto(NETFLIX);
  await play(page);
  await page.keyboard.press('x');
  await expect.poll(() => page.evaluate(() => window.seeks.length)).toBe(1);
  expect(await page.evaluate(() => window.wroteCurrentTime)).toBe(false);
});

test('skip on Netflix does nothing when its player is missing', async ({ context, play }) => {
  await serveNetflix(context);
  const page = await context.newPage();
  await page.goto(`${NETFLIX}?missing=1`);
  await play(page);
  await page.keyboard.press('x');
  await playsOn(page);
  expect(await page.evaluate(() => window.wroteCurrentTime)).toBe(false);
});

test('a player bundled into the site has no audio menu and keeps the other controls', async ({
  context,
  sites,
  play,
  openPopup,
}) => {
  const page = await context.newPage();
  await page.goto(sites.url('hls-bundled.html'));
  await play(page);
  await page.keyboard.press('d');
  await expect.poll(() => speedOf(page)).toBe(1.1);
  const popup = await openPopup(page);
  await expect(popup.getByLabel('Current speed')).toHaveText('1.1×');
  await expect(popup.getByRole('heading', { name: 'Audio track' })).toBeHidden();
});
