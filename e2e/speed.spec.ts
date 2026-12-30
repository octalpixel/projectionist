import { expect, speedOf, test } from './toolkit';

test('a speed survives a reload and applies to a new video before it plays', async ({ context, sites, play }) => {
  const page = await context.newPage();
  await page.goto(sites.url('replace.html'));
  await play(page);
  await page.keyboard.press('d');
  await page.keyboard.press('d');
  await expect.poll(() => speedOf(page)).toBe(1.2);

  await page.reload();
  await expect.poll(() => speedOf(page)).toBe(1.2);

  await page.locator('#replace').click();
  await expect(page.locator('video')).toHaveAttribute('src', '/media/second.mp4');
  await expect.poll(() => speedOf(page)).toBe(1.2);
});

test('fast key presses all count', async ({ context, sites, play }) => {
  const page = await context.newPage();
  await page.goto(sites.url('single.html'));
  await play(page);
  for (let press = 0; press < 12; press += 1) await page.keyboard.press('d');
  await expect.poll(() => speedOf(page)).toBe(2.2);
  await page.reload();
  await expect.poll(() => speedOf(page)).toBe(2.2);
});

test('reset forgets the speed', async ({ context, sites, play }) => {
  const page = await context.newPage();
  await page.goto(sites.url('single.html'));
  await play(page);
  await page.keyboard.press('g');
  await expect.poll(() => speedOf(page)).toBe(1.8);
  await page.keyboard.press('r');
  await expect.poll(() => speedOf(page)).toBe(1);
  await page.locator('video').evaluate((video: HTMLVideoElement) => {
    video.playbackRate = 1.3;
  });
  await page.keyboard.press('q');
  expect(await speedOf(page)).toBe(1.3);
});

test('each hostname keeps its own speed', async ({ context, sites, play }) => {
  const page = await context.newPage();
  await page.goto(sites.url('single.html'));
  await play(page);
  await page.keyboard.press('d');
  await expect.poll(() => speedOf(page)).toBe(1.1);
  const other = await context.newPage();
  await other.goto(sites.otherUrl('single.html'));
  await play(other);
  expect(await speedOf(other)).toBe(1);
});

test('the user wins against a page that always resets the speed', async ({ context, sites, play }) => {
  const page = await context.newPage();
  await page.goto(sites.url('fight.html'));
  await play(page);
  await page.keyboard.press('g');
  await expect.poll(() => speedOf(page)).toBe(1.8);
  await page.waitForFunction(() => document.querySelector('video')!.currentTime > 2);
  expect(await speedOf(page)).toBe(1.8);
  expect(await page.evaluate(() => window.rateChanges)).toBeLessThan(10);
});

test('a system shortcut does not switch off speed protection', async ({ context, sites, play }) => {
  const page = await context.newPage();
  await page.goto(sites.url('fight.html'));
  await play(page);
  await page.keyboard.down('Meta');
  await page.keyboard.down('c');
  await page.keyboard.up('Meta');
  await page.keyboard.press('g');
  await expect.poll(() => speedOf(page)).toBe(1.8);
  await page.waitForFunction(() => document.querySelector('video')!.currentTime > 1);
  expect(await speedOf(page)).toBe(1.8);
});

test("a speed from the page's own menu is remembered", async ({ context, sites, play }) => {
  const page = await context.newPage();
  await page.goto(sites.url('menu.html'));
  await play(page);
  await page.keyboard.press('g');
  await expect.poll(() => speedOf(page)).toBe(1.8);
  await page.locator('#fast').click();
  await expect(page.locator('output')).toHaveText('1.5x');
  await page.reload();
  await expect.poll(() => speedOf(page)).toBe(1.5);
});

test('a speed that lasts only while the pointer is down is not remembered', async ({ context, sites, play }) => {
  const page = await context.newPage();
  await page.goto(sites.url('hold.html'));
  await play(page);
  await page.keyboard.press('d');
  await expect.poll(() => speedOf(page)).toBe(1.1);
  await page.locator('video').hover({ position: { x: 40, y: 40 } });
  await page.mouse.down();
  await expect.poll(() => speedOf(page)).toBe(2);
  await page.mouse.up();
  await expect.poll(() => speedOf(page)).toBe(1.1);
  await page.reload();
  await expect.poll(() => speedOf(page)).toBe(1.1);
});

test('a page that Chrome restores gets the settings that changed meanwhile', async ({ context, sites, play, background }) => {
  const page = await context.newPage();
  await page.goto(sites.url('single.html'));
  await play(page);
  await background.evaluate(() => chrome.storage.local.set({ 'site:127.0.0.1': { speed: 1.5 } }));
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  await expect.poll(() => speedOf(page)).toBe(1.5);
  await page.keyboard.press('d');
  await expect.poll(() => speedOf(page)).toBe(1.6);
});
