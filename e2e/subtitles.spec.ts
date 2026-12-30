import type { Page } from '@playwright/test';
import { brightnessGrid, expect, pauseAt, test } from './toolkit';

const BLOCKS = '█'.repeat(12);

const SAMPLE = `1
00:00:01,000 --> 00:00:03,000
First line

2
00:00:02,000 --> 00:00:02,800
<b>Overlap</b> <img src=x onerror=alert(1)>line

3
00:00:04,000 --> 00:00:06,000
${BLOCKS}
${BLOCKS}
`;

const loadFile = async (popup: Page, name: string, body: Buffer | string): Promise<void> => {
  const chooser = popup.waitForEvent('filechooser');
  if (!(await popup.getByRole('button', { name: 'Load .srt file' }).isVisible())) {
    await popup.locator('summary', { hasText: 'Subtitles' }).click();
  }
  await popup.getByRole('button', { name: 'Load .srt file' }).click();
  await (await chooser).setFiles({ name, mimeType: 'application/x-subrip', buffer: Buffer.from(body) });
};

const shownText = async (page: Page): Promise<string> => {
  const session = await page.context().newCDPSession(page);
  const { nodes } = await session.send('Accessibility.getFullAXTree');
  await session.detach();
  return nodes.map((node) => String(node.name?.value ?? '')).join('\n');
};

const whiteCells = async (page: Page, selector: string): Promise<number> =>
  (await brightnessGrid(page, selector)).flat().filter((brightness) => brightness > 250).length;

test('a loaded file shows the right text at the right time, with an offset, until it is removed', async ({
  context,
  sites,
  play,
  openPopup,
}) => {
  const page = await context.newPage();
  await page.goto(sites.url('single.html'));
  await play(page);
  const popup = await openPopup(page);
  await loadFile(popup, 'clip.srt', SAMPLE);
  await expect(popup.getByText('clip.srt')).toBeVisible();
  await page.bringToFront();

  await pauseAt(page, 1.2);
  await expect.poll(() => shownText(page)).toContain('First line');
  expect(await shownText(page)).not.toContain('Overlap');
  await pauseAt(page, 2.3);
  await expect.poll(() => shownText(page)).toContain('Overlap line');
  expect(await shownText(page)).toContain('First line');
  await pauseAt(page, 0.7);
  await expect.poll(() => shownText(page)).not.toContain('First line');

  await popup.bringToFront();
  await popup.getByRole('button', { name: '−0.5' }).click();
  await expect(popup.getByLabel('Offset')).toHaveText('−0.5 s');
  await page.bringToFront();
  await expect.poll(() => shownText(page)).toContain('First line');

  await popup.bringToFront();
  await popup.getByRole('button', { name: 'Remove subtitles' }).click();
  await expect(popup.getByText('clip.srt')).toBeHidden();
  await page.bringToFront();
  await expect.poll(() => shownText(page)).not.toContain('First line');
});

test('the text is visible in fullscreen and on a zoomed picture', async ({ context, sites, play, openPopup }) => {
  const page = await context.newPage();
  await page.goto(sites.url('picture.html?src=/media/plain.mp4'));
  await play(page);
  await pauseAt(page, 3.5);
  expect(await whiteCells(page, '#player')).toBeLessThan(5);
  const popup = await openPopup(page);
  await loadFile(popup, 'clip.srt', SAMPLE);
  await expect(popup.getByText('clip.srt')).toBeVisible();
  await popup.locator('summary', { hasText: 'Picture' }).click();
  await popup.getByRole('slider', { name: 'Zoom' }).fill('2');
  await expect(popup.getByRole('button', { name: 'Reset picture' })).toBeVisible();
  await page.bringToFront();
  expect(await whiteCells(page, '#player')).toBeLessThan(5);
  await pauseAt(page, 4.4);
  await expect.poll(() => whiteCells(page, '#player')).toBeGreaterThan(8);
  await page.locator('#player').evaluate((player) => player.requestFullscreen());
  await expect.poll(() => page.evaluate(() => document.fullscreenElement !== null)).toBe(true);
  await expect.poll(() => whiteCells(page, '#player')).toBeGreaterThan(8);
});

test('a windows-1252 file shows its accents, and an unreadable file gives a reason', async ({
  context,
  sites,
  play,
  openPopup,
}) => {
  const page = await context.newPage();
  await page.goto(sites.url('single.html'));
  await play(page);
  const popup = await openPopup(page);
  await loadFile(popup, 'broken.srt', 'not a subtitle file');
  await expect(popup.getByText('This file has no subtitles that can be read.')).toBeVisible();
  await loadFile(popup, 'latin.srt', Buffer.from('1\n00:00:00,000 --> 00:00:10,000\nCafé\n', 'latin1'));
  await expect(popup.getByText('latin.srt')).toBeVisible();
  await page.bringToFront();
  await expect.poll(() => shownText(page)).toContain('Café');
});

test('size and background are kept for the site after a reload', async ({ context, sites, play, openPopup }) => {
  const page = await context.newPage();
  await page.goto(sites.url('single.html'));
  await play(page);
  const popup = await openPopup(page);
  await loadFile(popup, 'clip.srt', SAMPLE);
  await popup.getByRole('button', { name: 'Large' }).click();
  await expect(popup.getByRole('button', { name: 'Large' })).toHaveAttribute('aria-pressed', 'true');
  await popup.getByRole('switch', { name: 'Background' }).click();
  await page.reload();
  await play(page);
  const reopened = await openPopup(page);
  await loadFile(reopened, 'clip.srt', SAMPLE);
  await expect(reopened.getByRole('button', { name: 'Large' })).toHaveAttribute('aria-pressed', 'true');
  await expect(reopened.getByRole('switch', { name: 'Background' })).not.toBeChecked();
});

test('a quality change keeps the subtitles, and new media clears them', async ({
  context,
  sites,
  play,
  openPopup,
}) => {
  const page = await context.newPage();
  await page.goto(sites.url('quality.html'));
  const readyState = (): Promise<number> =>
    page.locator('video').evaluate((video: HTMLVideoElement) => video.readyState);
  await expect.poll(readyState).toBeGreaterThan(0);
  await play(page);
  const popup = await openPopup(page);
  await loadFile(popup, 'clip.srt', SAMPLE);
  await expect(popup.getByText('clip.srt')).toBeVisible();
  await page.bringToFront();
  await page.locator('#quality').click();
  await expect.poll(readyState).toBeGreaterThan(1);
  await pauseAt(page, 1.2);
  await expect.poll(() => shownText(page)).toContain('First line');
  await page.locator('video').evaluate((video: HTMLVideoElement) => {
    video.src = '/media/second.mp4';
  });
  await expect.poll(readyState).toBeGreaterThan(1);
  await pauseAt(page, 1.2);
  await expect.poll(() => shownText(page)).not.toContain('First line');
});

test('an audio player has no subtitle tools', async ({ context, sites, openPopup }) => {
  const page = await context.newPage();
  await page.goto(sites.url('audio.html'));
  await page.locator('#start').click();
  const popup = await openPopup(page);
  await expect(popup.getByLabel('Current speed')).toBeVisible();
  await expect(popup.locator('summary', { hasText: 'Subtitles' })).toBeHidden();
});
