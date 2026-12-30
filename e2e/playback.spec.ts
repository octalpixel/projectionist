import { readFile } from 'node:fs/promises';
import type { Download, FrameLocator, Page } from '@playwright/test';
import { expect, frameTimes, lastFrame, pauseAt, playsOn, recordFrames, test } from './toolkit';

type Place = Page | FrameLocator;

const isInPip = (place: Place): Promise<boolean> =>
  place.locator('video').evaluate((video: HTMLVideoElement) => document.pictureInPictureElement === video);

const pauseAndSettle = (page: Page): Promise<void> =>
  page.locator('video').evaluate(async (video: HTMLVideoElement) => {
    video.pause();
    for (let count = 0; count < 5; count += 1) await new Promise(requestAnimationFrame);
  });

const markLoop = async (page: Page, start: number, end: number): Promise<void> => {
  await pauseAt(page, start);
  await page.keyboard.press('a');
  await pauseAt(page, end);
  await page.keyboard.press('a');
};

const pictureSize = async (download: Download): Promise<{ width: number; height: number; colors: number }> => {
  const bytes = await readFile(await download.path());
  expect(bytes.subarray(1, 4).toString()).toBe('PNG');
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), colors: new Set(bytes).size };
};

test('the popup opens and closes picture-in-picture without a recent click on the page', async ({
  context,
  sites,
  play,
  openPopup,
  background,
}) => {
  const page = await context.newPage();
  await page.addInitScript(() => {
    setInterval(() => {
      document.title = navigator.userActivation.isActive ? 'clicked' : 'not clicked';
    }, 100);
  });
  await page.goto(sites.url('single.html'));
  await play(page);
  const popup = await openPopup(page);
  await expect
    .poll(() => background.evaluate(async () => (await chrome.tabs.query({})).some(({ title }) => title === 'not clicked')), {
      timeout: 12_000,
    })
    .toBe(true);
  const button = popup.getByRole('button', { name: 'Picture-in-picture' });
  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  expect(await isInPip(page)).toBe(true);
  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  expect(await isInPip(page)).toBe(false);
});

test('the shortcut opens and closes picture-in-picture', async ({ context, sites, play }) => {
  const page = await context.newPage();
  await page.goto(sites.url('single.html'));
  await play(page);
  await page.keyboard.press('p');
  await expect.poll(() => isInPip(page)).toBe(true);
  await page.keyboard.press('p');
  await expect.poll(() => isInPip(page)).toBe(false);
});

test('the popup says when a site blocks picture-in-picture', async ({ context, sites, play, openPopup }) => {
  const page = await context.newPage();
  await page.goto(sites.url('single.html'));
  await page.locator('video').evaluate((video: HTMLVideoElement) => {
    video.disablePictureInPicture = true;
  });
  await play(page);
  const popup = await openPopup(page);
  await popup.getByRole('button', { name: 'Picture-in-picture' }).click();
  await expect(popup.getByText('This site blocks picture-in-picture.')).toBeVisible();
  expect(await isInPip(page)).toBe(false);
});

test('a loop repeats at 2x speed, and the third press ends it', async ({ context, sites, play, openPopup }) => {
  const page = await context.newPage();
  await page.goto(sites.url('single.html'));
  await play(page);
  await markLoop(page, 2.6, 2);
  await expect((await openPopup(page)).getByRole('button', { name: 'Loop 0:02–0:02' })).toBeVisible();
  await page.bringToFront();
  await page.locator('video').evaluate((video: HTMLVideoElement) => {
    video.playbackRate = 2;
    return video.play();
  });
  await recordFrames(page);
  const returns = async (): Promise<number> => {
    const times = await frameTimes(page);
    return times.filter((time, index) => time < (times[index - 1] ?? 0)).length;
  };
  await expect.poll(returns).toBeGreaterThan(3);
  const times = await frameTimes(page);
  expect(Math.max(...times)).toBeLessThan(2.9);
  expect(Math.min(...times)).toBeGreaterThan(1.9);
  await page.keyboard.press('a');
  await expect.poll(() => lastFrame(page)).toBeGreaterThan(3.2);
});

test('a seek away from the loop ends it, and a double press does not start one', async ({
  context,
  sites,
  play,
  openPopup,
}) => {
  const page = await context.newPage();
  await page.goto(sites.url('single.html'));
  await play(page);
  await markLoop(page, 2, 2.6);
  await pauseAt(page, 6);
  const popup = await openPopup(page);
  await expect(popup.getByRole('button', { name: 'Loop', exact: true })).toBeVisible();
  await page.bringToFront();
  await page.keyboard.press('a');
  await page.keyboard.press('a');
  await expect((await openPopup(page)).getByRole('button', { name: 'Loop from 0:06' })).toBeVisible();
});

test('each frame step shows the neighbor of the visible frame', async ({ context, sites, play }) => {
  const page = await context.newPage();
  await page.goto(sites.url('single.html'));
  await play(page);
  await recordFrames(page);
  const visible = async (): Promise<number> => Math.round((await lastFrame(page)) * 25);
  for (let pause = 0; pause < 10; pause += 1) {
    const earlier = await visible();
    await page.locator('video').evaluate((video: HTMLVideoElement) => video.play());
    await expect.poll(visible).toBeGreaterThan(earlier + 3);
    await pauseAndSettle(page);
    const paused = await visible();
    for (const [key, expected] of [['.', 1], ['.', 2], [',', 1], [',', 0], [',', -1]] as const) {
      await page.keyboard.press(key);
      await expect.poll(visible).toBe(paused + expected);
    }
  }
});

test('frame step works on a video that the page may not read', async ({ context, sites, play }) => {
  const page = await context.newPage();
  await page.goto(sites.url(`tone.html?src=${sites.otherUrl('media/plain.mp4')}`));
  await play(page);
  await recordFrames(page);
  await pauseAt(page, 1.01);
  for (const [key, frame] of [['.', 26], ['.', 27], ['.', 28], [',', 27], [',', 26]] as const) {
    await page.keyboard.press(key);
    await expect.poll(async () => Math.round((await lastFrame(page)) * 25)).toBe(frame);
  }
});

test('a screenshot saves the picture at the size of the video', async ({ context, sites, play, openPopup }) => {
  const page = await context.newPage();
  await page.goto(sites.url('single.html'));
  await play(page);
  const popup = await openPopup(page);
  const saved = page.waitForEvent('download');
  await popup.getByRole('button', { name: 'Screenshot' }).click();
  const download = await saved;
  expect(download.suggestedFilename()).toMatch(/^Single video \d\.\d\d\.png$/);
  expect(await pictureSize(download)).toEqual({ width: 640, height: 360, colors: 256 });
});

test('the popup says when a site blocks screenshots', async ({ context, sites, play, openPopup }) => {
  const page = await context.newPage();
  await page.goto(sites.url(`tone.html?src=${sites.otherUrl('media/plain.mp4')}`));
  await play(page);
  await playsOn(page);
  let downloads = 0;
  page.on('download', () => (downloads += 1));
  const popup = await openPopup(page);
  await popup.getByRole('button', { name: 'Screenshot' }).click();
  await expect(popup.getByText('This site blocks screenshots.')).toBeVisible();
  expect(downloads).toBe(0);
});

test('the tools work on a video in a cross-origin frame', async ({ context, sites, openPopup }) => {
  const page = await context.newPage();
  await page.goto(sites.url(`frame-host.html?${sites.otherUrl('single.html')}`));
  const frame = page.frameLocator('iframe');
  await frame.locator('video').evaluate((video: HTMLVideoElement) => video.play());
  await playsOn(frame);
  const popup = await openPopup(page);
  await popup.getByRole('button', { name: 'Loop' }).click();
  await expect(popup.getByRole('button', { name: /^Loop from/ })).toBeVisible();
  const saved = page.waitForEvent('download');
  await popup.getByRole('button', { name: 'Screenshot' }).click();
  expect((await pictureSize(await saved)).width).toBe(640);
  await popup.getByRole('button', { name: 'Picture-in-picture' }).click();
  await expect.poll(() => isInPip(frame)).toBe(true);
});

test('the popup hides the playback tools for audio', async ({ context, sites, openPopup }) => {
  const page = await context.newPage();
  await page.goto(sites.url('audio.html'));
  await page.locator('#start').click();
  const popup = await openPopup(page);
  await expect(popup.getByLabel('Current speed')).toBeVisible();
  await expect(popup.getByRole('heading', { name: 'Playback' })).toBeHidden();
});

test('frame step fits the next video in the same player', async ({ context, sites, play }) => {
  const page = await context.newPage();
  await page.goto(sites.url('picture.html?src=/media/slow.mp4&swap=/media/fast.mp4'));
  await play(page);
  await recordFrames(page);
  await pauseAt(page, 1.05);
  await page.keyboard.press('.');
  await expect.poll(async () => Math.round((await lastFrame(page)) * 10)).toBe(11);
  await page.locator('#swap').click();
  await play(page);
  await pauseAt(page, 1.005);
  await page.keyboard.press('.');
  await expect.poll(async () => Math.round((await lastFrame(page)) * 60)).toBe(61);
});
