import type { Page } from '@playwright/test';
import { expect, test } from '../toolkit';

const switchTrack = async (
  page: Page,
  play: (page: Page, selector?: string) => Promise<void>,
  openPopup: (page: Page) => Promise<Page>,
): Promise<void> => {
  await play(page);
  const popup = await openPopup(page);
  const select = popup.getByLabel('Audio track');
  await expect(popup.getByRole('heading', { name: 'Audio track' })).toBeVisible();
  await expect.poll(() => select.locator('option').count()).toBeGreaterThan(1);
  const current = await select.inputValue();
  const values = await select.locator('option').evaluateAll((options) =>
    options.map((option) => (option instanceof HTMLOptionElement ? option.value : '')),
  );
  const next = values.find((value) => value !== '' && value !== current);
  if (next === undefined) throw new Error('No other audio track');
  await select.selectOption(next);
  await expect(select).toHaveValue(next);
};

test('hls.js demo can switch an audio track', async ({ context, play, openPopup }) => {
  const page = await context.newPage();
  await page.goto(
    'https://hlsjs.video-dev.org/demo/?src=https%3A%2F%2Fstorage.googleapis.com%2Fshaka-demo-assets%2Fangel-one-hls%2Fhls.m3u8',
    { waitUntil: 'domcontentloaded' },
  );
  await switchTrack(page, play, openPopup);
});

test('Shaka demo can switch an audio track', async ({ context, play, openPopup }) => {
  const page = await context.newPage();
  await page.goto('https://shaka-project.github.io/shaka-player/demo/', { waitUntil: 'domcontentloaded' });
  await page.getByText('ALL CONTENT').click();
  await page
    .locator('.asset-card')
    .filter({ hasText: 'presented in MPEG-DASH.' })
    .getByRole('button', { name: 'Play' })
    .click();
  await switchTrack(page, play, openPopup);
});

test('Video.js demo can switch an audio track', async ({ context, play, openPopup }) => {
  const page = await context.newPage();
  await page.goto(
    'https://videojs-http-streaming.netlify.app/?debug=false&autoplay=false&muted=false&fluid=false&minified=false&sync-workers=false&liveui=true&llhls=true&url=https%3A%2F%2Fstorage.googleapis.com%2Fshaka-demo-assets%2Fangel-one-hls%2Fhls.m3u8&type=application%2Fx-mpegurl&override-native=true',
    { waitUntil: 'domcontentloaded' },
  );
  await switchTrack(page, play, openPopup);
});
