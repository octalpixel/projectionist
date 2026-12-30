import { expect, pauseAt, test } from '../toolkit';

test('subtitles stay above the YouTube picture and end with the video', async ({ context, openPopup }) => {
  const page = await context.newPage();
  await page.goto('https://www.youtube.com/watch?v=iogcY_4xGjo', { waitUntil: 'domcontentloaded' });
  const video = page.locator('video');
  await video.evaluate((element: HTMLVideoElement) => element.play());
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.currentTime)).toBeGreaterThan(0.5);
  const popup = await openPopup(page);
  await popup.locator('summary', { hasText: 'Subtitles' }).click();
  const chooser = popup.waitForEvent('filechooser');
  await popup.getByRole('button', { name: 'Load .srt file' }).click();
  const buffer = Buffer.from('1\n00:00:00,000 --> 00:01:00,000\nSubtitle on YouTube\n');
  await (await chooser).setFiles({ name: 'clip.srt', mimeType: 'application/x-subrip', buffer });
  await expect(popup.getByText('clip.srt')).toBeVisible();
  await page.bringToFront();
  await pauseAt(page, 3);
  await expect.poll(() => page.evaluate(() => document.querySelector(':popover-open') !== null)).toBe(true);
  await page.evaluate(() => {
    const videoId = 'aqz-KE-bpKQ';
    const webCommandMetadata = { url: `/watch?v=${videoId}`, webPageType: 'WEB_PAGE_TYPE_WATCH', rootVe: 3832 };
    const endpoint = { commandMetadata: { webCommandMetadata }, watchEndpoint: { videoId } };
    const app = document.querySelector('ytd-app');
    if (app) Reflect.apply(Reflect.get(app, 'fire'), app, ['yt-navigate', { endpoint }]);
  });
  await expect(page).toHaveURL(/aqz-KE-bpKQ/);
  await expect.poll(() => page.evaluate(() => document.querySelector(':popover-open') !== null)).toBe(false);
});
