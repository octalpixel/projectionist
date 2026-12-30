import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { BrowserContext, Page, Worker } from '@playwright/test';
import { expect, frameTimes, hears, lastFrame, pauseAt, playsOn, recordFrames, shownText, speedOf, test } from './toolkit';

const MEDIA = join(import.meta.dirname, 'fixtures/media/player');

const openPlayer = async (context: BrowserContext, background: Worker): Promise<Page> => {
  const page = await context.newPage();
  await page.goto(new URL('/player.html', background.url()).href);
  return page;
};

const addFiles = async (page: Page, ...names: string[]): Promise<void> => {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Add files' }).click();
  await (await chooser).setFiles(names.map((name) => join(MEDIA, name)));
};

const drop = async (page: Page, target: string, files: string[]): Promise<void> => {
  const box = await page.locator(target).boundingBox();
  if (!box) throw new Error('Nothing to drop on');
  const session = await page.context().newCDPSession(page);
  const data = { items: [], files, dragOperationsMask: 1 };
  for (const type of ['dragEnter', 'dragOver', 'drop'] as const) {
    await session.send('Input.dispatchDragEvent', { type, x: box.x + 20, y: box.y + 10, data });
  }
  await session.detach();
};

const seek = (page: Page, time: number): Promise<void> =>
  page.locator('video').evaluate((video: HTMLVideoElement, target) => {
    video.currentTime = target;
  }, time);

const timeOf = (page: Page): Promise<number> =>
  page.locator('video').evaluate((video: HTMLVideoElement) => video.currentTime);

const secondsAhead = (page: Page): Promise<number> =>
  page
    .locator('video')
    .evaluate(({ buffered, currentTime }: HTMLVideoElement) =>
      buffered.length === 0 ? 0 : buffered.end(buffered.length - 1) - currentTime,
    );

const names = (page: Page) => page.locator('li .name');

const showControls = async (page: Page): Promise<void> => {
  await page.mouse.move(200, 200);
  await page.mouse.move(210, 210);
};

const openMenu = async (page: Page, name: string): Promise<void> => {
  await showControls(page);
  await page.getByRole('button', { name, exact: true }).click();
};

const playFromQueue = async (page: Page, name: string): Promise<void> => {
  await openMenu(page, 'Queue');
  await page.getByRole('button', { name: `Play ${name}` }).click();
};

const isPaused = (page: Page): Promise<boolean> =>
  page.locator('video').evaluate((video: HTMLVideoElement) => video.paused);

test('files play one after the other, and the speed and the audio language stay', async ({
  context,
  background,
  openPopup,
}) => {
  const page = await openPlayer(context, background);
  await addFiles(page, 'first.mkv', 'second.mp4');
  await hears(page, 440);
  const popup = await openPopup(page);
  await expect(popup.getByRole('heading', { level: 1 })).toHaveText('Video player');
  await popup.getByRole('button', { name: '1.25×' }).click();
  await popup.getByLabel('Audio track').selectOption({ label: 'Spanish' });
  await page.bringToFront();
  await expect(page).toHaveTitle('second.mp4');
  await hears(page, 880);
  expect(await speedOf(page)).toBe(1.25);
  await expect.poll(() => page.locator('video').evaluate((video: HTMLVideoElement) => video.ended)).toBe(true);
});

test('an audio switch changes the tone and does not skip a frame of the picture', async ({
  context,
  background,
  openPopup,
}) => {
  const page = await openPlayer(context, background);
  await addFiles(page, 'long.mp4');
  await hears(page, 440);
  const popup = await openPopup(page);
  await expect(popup.getByLabel('Audio track')).toBeVisible();
  await page.bringToFront();
  await recordFrames(page);
  await popup.getByLabel('Audio track').selectOption({ label: 'Spanish' });
  await hears(page, 880);
  await playsOn(page);
  const times = await frameTimes(page);
  const steps = times.slice(1).map((time, index) => time - (times[index] ?? 0));
  expect(Math.min(...steps)).toBeGreaterThanOrEqual(0);
  expect(Math.max(...steps)).toBeLessThan(0.5);
});

test('a seek far away shows the right frame and keeps the sound, the subtitles and the zoom', async ({
  context,
  background,
  openPopup,
}, testInfo) => {
  const folder = testInfo.outputPath('Films');
  await mkdir(join(folder, 'Season 1'), { recursive: true });
  await copyFile(join(MEDIA, 'long.mp4'), join(folder, 'Season 1', 'Film.mp4'));
  await copyFile(join(MEDIA, 'second.mp4'), join(folder, 'Other.mp4'));
  await writeFile(join(folder, 'Season 1', 'Film.en.srt'), '1\n00:01:00,000 --> 00:01:20,000\nFilm subtitle\n');
  await writeFile(join(folder, 'notes.txt'), 'not a video');
  const page = await openPlayer(context, background);
  await drop(page, 'main', [folder]);
  await expect(names(page)).toHaveText(['Film.mp4', 'Other.mp4']);
  await hears(page, 440);
  const popup = await openPopup(page);
  await popup.getByLabel('Audio track').selectOption({ label: 'Spanish' });
  await popup.locator('summary', { hasText: 'Picture' }).click();
  await popup.getByRole('slider', { name: 'Zoom' }).fill('1.5');
  await expect(popup.getByRole('button', { name: 'Reset picture' })).toBeVisible();
  await page.bringToFront();
  await recordFrames(page);
  await seek(page, 62);
  await expect.poll(() => lastFrame(page)).toBeGreaterThan(62);
  expect(await lastFrame(page)).toBeLessThan(66);
  await expect.poll(() => shownText(page)).toContain('Film subtitle');
  await hears(page, 880);
  await seek(page, 4);
  await expect.poll(() => lastFrame(page)).toBeLessThan(10);
  await playsOn(page);
  await hears(page, 880);
  const reopened = await openPopup(page);
  await expect(reopened.getByText('Film.en.srt')).toBeVisible();
  await expect(reopened.getByRole('slider', { name: 'Zoom' })).toHaveValue('1.5');
});

test('the queue is sorted, can be changed with the keyboard, takes dropped files, and can be hidden', async ({
  context,
  background,
}) => {
  const page = await openPlayer(context, background);
  await addFiles(page, 'EP 10.mp4', 'EP 2.mp4');
  await openMenu(page, 'Queue');
  await expect(names(page)).toHaveText(['EP 2.mp4', 'EP 10.mp4']);
  await page.getByRole('button', { name: 'Move EP 10.mp4 up' }).press('Enter');
  await expect(names(page)).toHaveText(['EP 10.mp4', 'EP 2.mp4']);
  await drop(page, 'li >> nth=0', [join(MEDIA, 'long.mp4')]);
  await expect(names(page)).toHaveText(['EP 10.mp4', 'EP 2.mp4', 'long.mp4']);
  await names(page).filter({ hasText: 'EP 10.mp4' }).dragTo(names(page).filter({ hasText: 'long.mp4' }));
  await expect(names(page)).toHaveText(['EP 2.mp4', 'long.mp4', 'EP 10.mp4']);
  await page.getByRole('button', { name: 'Remove EP 10.mp4' }).press('Enter');
  await expect(names(page)).toHaveText(['EP 2.mp4', 'long.mp4']);
  await page.getByRole('button', { name: 'Remove EP 2.mp4' }).press('Enter');
  await expect(page).toHaveTitle('long.mp4');
  await playsOn(page);
  await page.getByRole('button', { name: 'Queue', exact: true }).press('Enter');
  await expect(page.getByRole('button', { name: 'Add files' })).toBeHidden();
  await page.getByRole('button', { name: 'Queue', exact: true }).press('Enter');
  await page.getByRole('button', { name: 'Clear' }).press('Enter');
  await expect(page.getByText('Drop videos or a folder here')).toBeVisible();
});

test('a file that cannot play shows the reason, and the next one plays, also without sound', async ({
  context,
  background,
}) => {
  const page = await openPlayer(context, background);
  await addFiles(page, 'no-decoder.mkv', 'silent.webm');
  await expect(page.locator('li', { hasText: 'no-decoder.mkv' })).toContainText('Chrome cannot play TRUEHD sound.');
  await expect(page.getByRole('status')).toHaveText('no-decoder.mkv: Chrome cannot play TRUEHD sound.');
  await expect(page).toHaveTitle('silent.webm');
  await playsOn(page);
});

test('a single file that cannot play leaves the queue open with the reason', async ({ context, background }) => {
  const page = await openPlayer(context, background);
  await addFiles(page, 'no-decoder.mkv');
  await expect(page.locator('li', { hasText: 'no-decoder.mkv' })).toBeVisible();
  await expect(page.locator('li .problem')).toHaveText('Chrome cannot play TRUEHD sound.');
});

test('the controls hide while a video plays, and stay while it is paused or a menu is open', async ({
  context,
  background,
}) => {
  const page = await openPlayer(context, background);
  await addFiles(page, 'long.mp4');
  await playsOn(page);
  const controls = page.locator('.bar');
  await expect(controls).toHaveCSS('opacity', '0');
  await showControls(page);
  await expect(controls).toHaveCSS('opacity', '1');
  await expect(controls).toHaveCSS('opacity', '0');
  await page.mouse.click(300, 300);
  expect(await isPaused(page)).toBe(true);
  await seek(page, 8);
  await expect(page.getByRole('slider', { name: 'Position' })).toHaveValue('8');
  await openMenu(page, 'Queue');
  await page.mouse.click(300, 300);
  await expect(page.getByRole('button', { name: 'Clear' })).toBeHidden();
  expect(await isPaused(page)).toBe(true);
  await page.mouse.click(300, 300);
  await playsOn(page);
});

test('the keyboard plays, seeks, mutes, fills the screen and goes to the next file', async ({ context, background }) => {
  const page = await openPlayer(context, background);
  await addFiles(page, 'long.mp4', 'second.mp4');
  await playsOn(page);
  await page.keyboard.press('Space');
  await expect.poll(() => isPaused(page)).toBe(true);
  const from = await timeOf(page);
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => timeOf(page)).toBeCloseTo(from + 10, 1);
  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => timeOf(page)).toBeCloseTo(from, 1);
  await page.keyboard.press('m');
  await expect(page.getByRole('button', { name: 'Unmute' })).toBeVisible();
  await page.keyboard.press('f');
  await expect(page.getByRole('button', { name: 'Exit fullscreen' })).toBeVisible();
  await page.keyboard.press('n');
  await expect(page).toHaveTitle('second.mp4');
  await expect(page.getByRole('button', { name: 'Exit fullscreen' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Next' })).toBeDisabled();
});

test('sound, subtitles, timing, size and speed can be changed in fullscreen', async ({ context, background }) => {
  const page = await openPlayer(context, background);
  await addFiles(page, 'inside.mkv');
  await hears(page, 440);
  await openMenu(page, 'Fullscreen');
  await openMenu(page, 'Audio and subtitles');
  const menu = page.locator('.tracks');
  await menu.getByRole('button', { name: 'Spanish' }).first().click();
  await hears(page, 880);
  await pauseAt(page, 16.5);
  const clip = { x: 340, y: 20, width: 600, height: 120 };
  const looksLike = (picture: Buffer) => expect.poll(async () => (await page.screenshot({ clip })).equals(picture));
  const withoutText = await page.screenshot({ clip });
  await menu.getByRole('button', { name: 'English' }).last().click();
  await looksLike(withoutText).toBe(false);
  const medium = await page.screenshot({ clip });
  await menu.getByRole('button', { name: 'Large' }).click();
  await looksLike(medium).toBe(false);
  const large = await page.screenshot({ clip });
  await menu.getByRole('button', { name: '+0.5' }).click();
  await menu.getByRole('button', { name: '+0.1' }).click();
  await expect(menu.getByLabel('Offset')).toHaveText('+0.6 s');
  await looksLike(large).toBe(false);
  await menu.getByRole('button', { name: 'Off' }).click();
  await looksLike(withoutText).toBe(true);
  await openMenu(page, 'Speed');
  await page.getByRole('button', { name: '1.5×' }).click();
  await expect.poll(() => speedOf(page)).toBe(1.5);
  await expect(page.getByRole('button', { name: 'Speed', exact: true })).toHaveText('1.5×');
});

test('Dolby and DTS sound play, also after a switch and a seek, until the end', async ({
  context,
  background,
  openPopup,
}) => {
  const page = await openPlayer(context, background);
  await addFiles(page, 'inside.mkv');
  await hears(page, 440);
  const popup = await openPopup(page);
  await popup.getByLabel('Audio track').selectOption({ label: 'Spanish' });
  await page.bringToFront();
  await hears(page, 880);
  await popup.getByLabel('Audio track').selectOption({ label: 'French' });
  await seek(page, 1);
  await hears(page, 660);
  await seek(page, 15);
  await hears(page, 660);
  await playsOn(page);
  await expect.poll(() => page.locator('video').evaluate((video: HTMLVideoElement) => video.ended)).toBe(true);
});

test('subtitles inside a file can be chosen, stay chosen for the next file, and can be turned off', async ({
  context,
  background,
  openPopup,
}, testInfo) => {
  const next = testInfo.outputPath('next.mkv');
  await copyFile(join(MEDIA, 'inside.mkv'), next);
  const page = await openPlayer(context, background);
  await addFiles(page, 'inside.mkv');
  await playsOn(page);
  const popup = await openPopup(page);
  const choice = popup.getByLabel('Subtitle track');
  await expect(choice.locator('option')).toHaveText(['Off', 'English', 'Spanish']);
  await choice.selectOption({ label: 'English' });
  await expect(popup.getByLabel('Offset')).toBeVisible();
  await page.bringToFront();
  await pauseAt(page, 16.5);
  await expect.poll(() => shownText(page)).toContain('English line 16');
  await choice.selectOption({ label: 'Spanish' });
  await expect.poll(() => shownText(page)).toContain('Hola, uno\ndos 16');
  expect(await shownText(page)).not.toContain('English line');

  await drop(page, 'main', [next]);
  await playFromQueue(page, 'next.mkv');
  await expect.poll(() => shownText(page)).toContain('Hola, uno');
  await choice.selectOption({ label: 'Off' });
  await expect.poll(() => shownText(page)).not.toContain('Hola, uno');
  await playFromQueue(page, 'inside.mkv');
  await playsOn(page);
  await expect((await openPopup(page)).getByLabel('Subtitle track').locator('option:checked')).toHaveText('Off');
  expect(await shownText(page)).not.toContain('Hola, uno');
});

test('a file continues where it was closed, also after a reload', async ({ context, background }) => {
  const page = await openPlayer(context, background);
  await addFiles(page, 'long.mp4');
  await playsOn(page);
  await seek(page, 40);
  await playsOn(page);
  await page.reload();
  await addFiles(page, 'long.mp4');
  await expect.poll(() => timeOf(page)).toBeGreaterThan(40);
  await playsOn(page);
  expect(await timeOf(page)).toBeLessThan(50);
});

test('boosted sound and a screenshot work, and only a few seconds are read ahead', async ({
  context,
  background,
  openPopup,
}) => {
  const page = await openPlayer(context, background);
  await addFiles(page, 'long.mp4');
  await playsOn(page);
  expect(await secondsAhead(page)).toBeGreaterThan(5);
  expect(await secondsAhead(page)).toBeLessThan(15);
  const popup = await openPopup(page);
  await popup.getByRole('slider', { name: 'Boost' }).fill('2');
  await expect(popup.getByLabel('Current boost')).toHaveText('200%');
  const saved = page.waitForEvent('download');
  await popup.getByRole('button', { name: 'Screenshot' }).click();
  expect((await saved).suggestedFilename()).toMatch(/\.png$/);
  await page.bringToFront();
  await playsOn(page);
  await hears(page, 440);
});

test('the popup opens one player, also from a page that Chrome protects', async ({ context, openPopup }) => {
  const page = await context.newPage();
  await page.goto('chrome://version');
  const opened = context.waitForEvent('page', (other) => other.url().endsWith('/player.html'));
  await (await openPopup(page)).getByRole('button', { name: 'Open player' }).click();
  const player = await opened;
  await expect(player.getByText('Drop videos or a folder here')).toBeVisible();
  await (await openPopup(page)).getByRole('button', { name: 'Open player' }).click();
  await expect.poll(() => player.evaluate(() => document.visibilityState)).toBe('visible');
  expect(context.pages().filter((other) => other.url().endsWith('/player.html'))).toHaveLength(1);
});

for (const [name, place] of [
  ['short-sound.mp4', 'sound'],
  ['short-picture.mp4', 'picture'],
] as const) {
  test(`a file plays to its end when the ${place} ends early`, async ({ context, background }) => {
    const page = await openPlayer(context, background);
    await addFiles(page, name);
    await playsOn(page);
    await seek(page, 4);
    await expect.poll(() => timeOf(page), { timeout: 10_000 }).toBeGreaterThan(6);
    await seek(page, 30);
    await playsOn(page);
    await seek(page, 1);
    await playsOn(page);
    await seek(page, 39);
    await expect.poll(() => page.locator('video').evaluate((video: HTMLVideoElement) => video.ended)).toBe(true);
  });
}

test('damaged files show the reason, and a file without its end plays as far as it can', async ({
  context,
  background,
}, testInfo) => {
  const cut = async (source: string, bytes: number, name: string): Promise<string> => {
    const path = testInfo.outputPath(name);
    await writeFile(path, (await readFile(join(MEDIA, source))).subarray(0, bytes));
    return path;
  };
  const noIndex = await cut('long.mp4', 200_000, 'a.mp4');
  const noEnd = await cut('short-sound.mp4', 20_000, 'c.mp4');
  const noSound = testInfo.outputPath('b.mkv');
  await copyFile(join(MEDIA, 'empty-sound.mkv'), noSound);
  const page = await openPlayer(context, background);
  await drop(page, 'main', [noIndex, noSound, noEnd, join(MEDIA, 'silent.webm')]);
  await expect(page).toHaveTitle('c.mp4');
  await expect(page.locator('li', { hasText: 'a.mp4' })).toContainText('This file is damaged.');
  await expect(page.locator('li', { hasText: 'b.mkv' })).toContainText('This file is damaged.');
  await playsOn(page);
  await expect(page).toHaveTitle('silent.webm', { timeout: 10_000 });
  await playsOn(page);
});

test('the chosen audio language is used again when the same file plays again', async ({
  context,
  background,
  openPopup,
}) => {
  const page = await openPlayer(context, background);
  await addFiles(page, 'long.mp4');
  await hears(page, 440);
  await (await openPopup(page)).getByLabel('Audio track').selectOption({ label: 'Spanish' });
  await page.bringToFront();
  await hears(page, 880);
  await playFromQueue(page, 'long.mp4');
  await hears(page, 880);
  await expect((await openPopup(page)).getByLabel('Audio track').locator('option:checked')).toHaveText('Spanish');
});

for (const name of ['few-keys.mkv', 'few-keys.webm']) {
  test(`${name} plays although its full frames are 15 seconds apart`, async ({ context, background }) => {
    const page = await openPlayer(context, background);
    await addFiles(page, name);
    await playsOn(page);
    await seek(page, 14);
    await expect.poll(() => timeOf(page)).toBeGreaterThan(15.5);
    await seek(page, 38);
    await expect.poll(() => page.locator('video').evaluate((video: HTMLVideoElement) => video.ended)).toBe(true);
  });
}
