import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, hears, speedOf, test } from './toolkit';

const fileUrl = (name: string): string =>
  pathToFileURL(join(import.meta.dirname, 'fixtures/media/local', name)).href;

test.describe('with the Chrome setting on', () => {
  test.use({ localTracks: true });

  test('a local file lists its languages, and the next file keeps the language and speed', async ({
    context,
    play,
    openPopup,
  }) => {
    const page = await context.newPage();
    await page.goto(fileUrl('first.mkv'));
    await play(page);
    await hears(page, 440);
    await page.keyboard.press('g');
    const popup = await openPopup(page);
    await expect(popup.getByRole('heading', { level: 1 })).toHaveText('Local files');
    const menu = popup.getByLabel('Audio track');
    await expect(menu.locator('option')).toHaveText(['English', 'French', 'Spanish']);
    await menu.selectOption({ label: 'Spanish' });
    await expect(popup.getByText('Remembered: Spanish')).toBeVisible();
    await hears(page, 880);
    await page.goto(fileUrl('second.mp4'));
    await play(page);
    await hears(page, 880);
    expect(await speedOf(page)).toBe(1.8);
  });
});

test('with the Chrome setting off, the popup explains it and the other controls work', async ({
  context,
  play,
  openPopup,
}) => {
  const page = await context.newPage();
  await page.goto(fileUrl('first.mkv'));
  await play(page);
  await page.keyboard.press('d');
  await expect.poll(() => speedOf(page)).toBe(1.1);
  const popup = await openPopup(page);
  await expect(popup.getByText(/^Chrome hides the audio tracks of local files/)).toBeVisible();
  await expect(popup.getByLabel('Audio track')).toBeHidden();
  const opened = context.waitForEvent('page');
  await popup.getByRole('button', { name: 'Open the Chrome setting' }).click();
  await expect.poll(async () => (await opened).url()).toContain('chrome://flags');
});
