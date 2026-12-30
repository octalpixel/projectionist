import { expect, test } from '../toolkit';

test('zoom and reset work on YouTube, and its controls stay in place', async ({ context, openPopup }) => {
  const page = await context.newPage();
  await page.goto('https://www.youtube.com/watch?v=iogcY_4xGjo', { waitUntil: 'domcontentloaded' });
  const video = page.locator('video');
  const controls = page.locator('.ytp-chrome-bottom');
  await video.evaluate((element: HTMLVideoElement) => element.play());
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.currentTime)).toBeGreaterThan(0.5);
  const before = await controls.boundingBox();
  const width = async (): Promise<number> => (await video.boundingBox())?.width ?? 0;
  const normal = await width();
  const popup = await openPopup(page);
  await popup.locator('summary', { hasText: 'Picture' }).click();
  await popup.getByRole('slider', { name: 'Zoom' }).fill('1.3');
  await expect.poll(width).toBeCloseTo(normal * 1.3, 0);
  await page.bringToFront();
  await page.setViewportSize({ width: 1100, height: 700 });
  await expect.poll(width).not.toBeCloseTo(normal * 1.3, 0);
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect.poll(width).toBeCloseTo(normal * 1.3, 0);
  await page.locator('#movie_player').hover();
  await expect(controls).toBeVisible();
  expect(await controls.boundingBox()).toEqual(before);
  await popup.getByRole('button', { name: 'Reset picture' }).click();
  await expect.poll(width).toBeCloseTo(normal, 0);
});
