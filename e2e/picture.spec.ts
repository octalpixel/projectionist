import type { Page } from '@playwright/test';
import { brightnessGrid, expect, pauseAt, test, type Grid } from './toolkit';

const mean = (values: number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length;

const difference = (left: Grid, right: Grid): number =>
  mean(left.flatMap((row, y) => row.map((value, x) => Math.abs(value - (right[y]?.[x] ?? 0)))));

const edges = (grid: Grid): number => Math.min(mean(grid.at(0) ?? []), mean(grid.at(-1) ?? []));

const openPicture = async (popup: Page): Promise<void> => {
  await popup.locator('summary', { hasText: 'Picture' }).click();
};

test('Fill removes the black bars, also in fullscreen, and the zoomed picture stays inside its player', async ({
  context,
  sites,
  play,
  openPopup,
}) => {
  const page = await context.newPage();
  await page.goto(sites.url('picture.html?src=/media/wide.mp4'));
  await play(page);
  await pauseAt(page, 0.4);
  expect(edges(await brightnessGrid(page, '#player'))).toBeLessThan(5);
  const around = await page.locator('#around').screenshot();
  const popup = await openPopup(page);
  await openPicture(popup);
  await popup.getByRole('button', { name: 'Fill the player' }).click();
  await expect(popup.getByRole('button', { name: 'Reset picture' })).toBeVisible();
  await page.bringToFront();
  expect(edges(await brightnessGrid(page, '#player'))).toBeGreaterThan(30);
  expect((await page.locator('#around').screenshot()).equals(around)).toBe(true);
  await page.locator('#player').evaluate((player) => player.requestFullscreen());
  await expect.poll(async () => edges(await brightnessGrid(page, '#player'))).toBeGreaterThan(30);
});

test('mirror swaps left and right, and half brightness halves the light', async ({
  context,
  sites,
  play,
  openPopup,
}) => {
  const page = await context.newPage();
  await page.goto(sites.url('picture.html?src=/media/plain.mp4'));
  await play(page);
  await pauseAt(page, 0.4);
  const before = await brightnessGrid(page, '#player');
  const swapped = before.map((row) => row.toReversed());
  expect(difference(before, swapped)).toBeGreaterThan(20);
  const popup = await openPopup(page);
  await openPicture(popup);
  await popup.getByRole('switch', { name: 'Mirror' }).click();
  await expect(popup.getByRole('button', { name: 'Reset picture' })).toBeVisible();
  await page.bringToFront();
  const mirrored = await brightnessGrid(page, '#player');
  expect(difference(mirrored, swapped)).toBeLessThan(5);
  await popup.getByRole('slider', { name: 'Brightness' }).fill('0.5');
  const half = mean(mirrored.flat()) / 2;
  await expect.poll(async () => Math.abs(mean((await brightnessGrid(page, '#player')).flat()) - half)).toBeLessThan(3);
});

test("the picture survives a style rewrite, keeps the site's own transform, and Reset restores everything", async ({
  context,
  sites,
  play,
  openPopup,
}) => {
  const page = await context.newPage();
  await page.goto(sites.url('picture.html?src=/media/plain.mp4'));
  await play(page);
  const video = page.locator('video');
  await video.evaluate((element) => element.setAttribute('style', 'transform: translateX(40px)'));
  await pauseAt(page, 0.4);
  const html = await page.locator('#player').evaluate((player) => player.outerHTML);
  const before = await brightnessGrid(page, '#player');
  const popup = await openPopup(page);
  await openPicture(popup);
  await popup.getByRole('slider', { name: 'Zoom' }).fill('1.5');
  await expect(popup.getByRole('button', { name: 'Reset picture' })).toBeVisible();
  await page.bringToFront();
  const zoomed = await brightnessGrid(page, '#player');
  expect(difference(zoomed, before)).toBeGreaterThan(10);
  await video.evaluate((element) => element.setAttribute('style', 'transform: translateX(40px); top: 0'));
  expect(difference(await brightnessGrid(page, '#player'), zoomed)).toBeLessThan(1);
  await video.evaluate((element) => element.setAttribute('style', 'transform: translateX(40px)'));
  await popup.getByRole('button', { name: 'Reset picture' }).click();
  await expect(popup.getByRole('button', { name: 'Reset picture' })).toBeHidden();
  await page.bringToFront();
  expect(difference(await brightnessGrid(page, '#player'), before)).toBeLessThan(1);
  expect(await page.locator('#player').evaluate((player) => player.outerHTML)).toBe(html);
});

test('Fill works in a closed shadow root', async ({ context, sites, openPopup }) => {
  const page = await context.newPage();
  await page.goto(sites.url('picture-shadow.html'));
  await page.evaluate(() => window.media.play());
  await expect.poll(() => page.evaluate(() => window.media.currentTime)).toBeGreaterThan(0.2);
  expect(edges(await brightnessGrid(page, '#host'))).toBeLessThan(5);
  const popup = await openPopup(page);
  await openPicture(popup);
  await popup.getByRole('button', { name: 'Fill the player' }).click();
  await expect(popup.getByRole('button', { name: 'Reset picture' })).toBeVisible();
  await page.bringToFront();
  expect(edges(await brightnessGrid(page, '#host'))).toBeGreaterThan(30);
});

test('the next video in the same player starts with a normal picture', async ({ context, sites, play, openPopup }) => {
  const page = await context.newPage();
  await page.goto(sites.url('picture.html?src=/media/plain.mp4'));
  await play(page);
  const popup = await openPopup(page);
  await openPicture(popup);
  await popup.getByRole('slider', { name: 'Zoom' }).fill('1.5');
  await expect(popup.getByRole('button', { name: 'Reset picture' })).toBeVisible();
  await page.locator('#swap').click();
  await play(page);
  const again = await openPopup(page);
  await openPicture(again);
  await expect(again.getByRole('slider', { name: 'Zoom' })).toHaveValue('1');
});

test('a zoomed video stays visible when the element around it has no height', async ({
  context,
  sites,
  play,
  openPopup,
}) => {
  const page = await context.newPage();
  await page.goto(sites.url('picture.html?src=/media/plain.mp4'));
  await page.locator('#player').evaluate((player) => {
    const wrapper = document.createElement('div');
    wrapper.style.position = 'relative';
    wrapper.append(...player.childNodes);
    player.append(wrapper);
    player.style.position = 'relative';
    const video = player.querySelector('video');
    if (video) Object.assign(video.style, { position: 'absolute', width: '640px', height: '360px' });
  });
  await play(page);
  await pauseAt(page, 0.4);
  const popup = await openPopup(page);
  await openPicture(popup);
  await popup.getByRole('slider', { name: 'Zoom' }).fill('1.5');
  await expect(popup.getByRole('button', { name: 'Reset picture' })).toBeVisible();
  await page.bringToFront();
  expect(edges(await brightnessGrid(page, '#player'))).toBeGreaterThan(30);
});

test('a picture change on a video without a player around it leaves the page scrollable', async ({
  context,
  sites,
  play,
  openPopup,
}) => {
  const page = await context.newPage();
  await page.goto(sites.url('single.html'));
  await page.evaluate(() => {
    document.body.style.height = '5000px';
  });
  await play(page);
  const popup = await openPopup(page);
  await openPicture(popup);
  await popup.getByRole('slider', { name: 'Zoom' }).fill('1.5');
  await expect(popup.getByRole('button', { name: 'Reset picture' })).toBeVisible();
  await page.bringToFront();
  await page.mouse.move(700, 300);
  await page.mouse.wheel(0, 400);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(100);
});

test('Fill on a hidden video keeps the popup working', async ({ context, sites, play, openPopup }) => {
  const page = await context.newPage();
  await page.goto(sites.url('picture.html'));
  await play(page);
  await page.locator('#player').evaluate((player: HTMLElement) => {
    player.style.display = 'none';
  });
  const popup = await openPopup(page);
  await openPicture(popup);
  await popup.getByRole('button', { name: 'Fill the player' }).click();
  await expect(popup.getByRole('slider', { name: 'Zoom' })).toHaveValue('1');
  await popup.getByRole('button', { name: '1.25×' }).click();
  await expect.poll(() => page.locator('video').evaluate((video: HTMLVideoElement) => video.playbackRate)).toBe(1.25);
  await expect((await openPopup(page)).getByRole('heading', { level: 1 })).toHaveText('127.0.0.1');
});
