import type { Page } from '@playwright/test';
import { expect, pauseAt, test } from './toolkit';

type Grid = number[][];

const brightnessGrid = async (page: Page, selector = '#player'): Promise<Grid> => {
  const image = await page.locator(selector).screenshot();
  return page.evaluate(async (base64) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${base64}`)).blob());
    const canvas = new OffscreenCanvas(32, 18);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('No canvas');
    context.drawImage(bitmap, 0, 0, 32, 18);
    const { data } = context.getImageData(0, 0, 32, 18);
    const brightness = (x: number, y: number): number =>
      [0, 1, 2].reduce((sum, channel) => sum + (data[(y * 32 + x) * 4 + channel] ?? 0), 0) / 3;
    return Array.from({ length: 18 }, (_row, y) => Array.from({ length: 32 }, (_column, x) => brightness(x, y)));
  }, image.toString('base64'));
};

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
  expect(edges(await brightnessGrid(page))).toBeLessThan(5);
  const around = await page.locator('#around').screenshot();
  const popup = await openPopup(page);
  await openPicture(popup);
  await popup.getByRole('button', { name: 'Fill the player' }).click();
  await expect(popup.getByRole('button', { name: 'Reset picture' })).toBeVisible();
  await page.bringToFront();
  expect(edges(await brightnessGrid(page))).toBeGreaterThan(30);
  expect((await page.locator('#around').screenshot()).equals(around)).toBe(true);
  await page.locator('#player').evaluate((player) => player.requestFullscreen());
  await expect.poll(async () => edges(await brightnessGrid(page, 'html'))).toBeGreaterThan(30);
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
  const before = await brightnessGrid(page);
  const swapped = before.map((row) => row.toReversed());
  expect(difference(before, swapped)).toBeGreaterThan(20);
  const popup = await openPopup(page);
  await openPicture(popup);
  await popup.getByRole('switch', { name: 'Mirror' }).click();
  await expect(popup.getByRole('button', { name: 'Reset picture' })).toBeVisible();
  await page.bringToFront();
  const mirrored = await brightnessGrid(page);
  expect(difference(mirrored, swapped)).toBeLessThan(5);
  await popup.getByRole('slider', { name: 'Brightness' }).fill('0.5');
  const half = mean(mirrored.flat()) / 2;
  await expect.poll(async () => Math.abs(mean((await brightnessGrid(page)).flat()) - half)).toBeLessThan(3);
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
  const before = await brightnessGrid(page);
  const popup = await openPopup(page);
  await openPicture(popup);
  await popup.getByRole('slider', { name: 'Zoom' }).fill('1.5');
  await expect(popup.getByRole('button', { name: 'Reset picture' })).toBeVisible();
  await page.bringToFront();
  const zoomed = await brightnessGrid(page);
  expect(difference(zoomed, before)).toBeGreaterThan(10);
  await video.evaluate((element) => element.setAttribute('style', 'transform: translateX(40px); top: 0'));
  expect(difference(await brightnessGrid(page), zoomed)).toBeLessThan(1);
  await video.evaluate((element) => element.setAttribute('style', 'transform: translateX(40px)'));
  await popup.getByRole('button', { name: 'Reset picture' }).click();
  await expect(popup.getByRole('button', { name: 'Reset picture' })).toBeHidden();
  await page.bringToFront();
  expect(difference(await brightnessGrid(page), before)).toBeLessThan(1);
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
