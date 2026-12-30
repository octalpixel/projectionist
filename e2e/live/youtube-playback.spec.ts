import { readFile } from 'node:fs/promises';
import { expect, lastFrame, recordFrames, test } from '../toolkit';

const VIDEO = 'iogcY_4xGjo';

test('playback tools work on YouTube', async ({ context, openPopup }) => {
  const page = await context.newPage();
  await page.goto(`https://www.youtube.com/watch?v=${VIDEO}`, { waitUntil: 'domcontentloaded' });
  await page.locator('video').evaluate((video: HTMLVideoElement) => video.play());
  await expect.poll(() => page.locator('video').evaluate((video: HTMLVideoElement) => video.readyState)).toBeGreaterThan(2);

  await page.keyboard.press('p');
  await expect
    .poll(() => page.locator('video').evaluate((video: HTMLVideoElement) => document.pictureInPictureElement === video))
    .toBe(true);
  await page.keyboard.press('p');
  await expect
    .poll(() => page.locator('video').evaluate((video: HTMLVideoElement) => document.pictureInPictureElement === video))
    .toBe(false);

  await page.keyboard.press('a');
  await expect
    .poll(() => page.locator('video').evaluate((video: HTMLVideoElement) => video.currentTime))
    .toBeGreaterThan(0.4);
  await page.keyboard.press('a');
  const popup = await openPopup(page);
  await expect(popup.getByRole('button', { name: /Loop / })).toBeVisible();
  await page.locator('video').evaluate((video: HTMLVideoElement) => {
    video.currentTime = Math.min(5, Math.max(0, video.duration - 2));
  });
  const cleared = await openPopup(page);
  await expect(cleared.getByRole('button', { name: 'Loop', exact: true })).toBeVisible();
  await page.locator('video').evaluate((video: HTMLVideoElement) => video.play());

  await recordFrames(page);
  await expect.poll(() => lastFrame(page)).toBeGreaterThan(0);
  await page.locator('video').evaluate((video: HTMLVideoElement) => video.pause());
  const before = await lastFrame(page);
  await page.keyboard.press('.');
  await expect.poll(() => lastFrame(page)).toBeGreaterThan(before);

  const pending = page.waitForEvent('download');
  await popup.getByRole('button', { name: 'Screenshot' }).click();
  const download = await pending;
  const path = await download.path();
  if (!path) throw new Error('The screenshot was not saved');
  const bytes = await readFile(path);
  expect(bytes.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  expect(bytes.byteLength).toBeGreaterThan(8_000);
});
