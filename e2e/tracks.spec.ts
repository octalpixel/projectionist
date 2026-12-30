import { expect, playsOn, speedOf, test } from './toolkit';

const currentTrack = (page: { evaluate: (fn: () => string | null) => Promise<string | null> }) =>
  page.evaluate(() => {
    const player = document.querySelector('#movie_player');
    if (!(player instanceof HTMLElement)) return null;
    const getAudioTrack = Reflect.get(player, 'getAudioTrack');
    if (typeof getAudioTrack !== 'function') return null;
    const track = Reflect.apply(getAudioTrack, player, []);
    if (typeof track !== 'object' || track === null) return null;
    const id = Reflect.get(track, 'id');
    return typeof id === 'string' ? id : null;
  });

test('no audio switch happens when the user never picked a track', async ({ context, sites, play, openPopup }) => {
  const page = await context.newPage();
  await page.goto(sites.url('tracks.html?v=one'));
  await play(page);
  await expect.poll(() => currentTrack(page)).toBe('en-orig');
  const popup = await openPopup(page);
  await expect(popup.getByRole('heading', { name: 'Audio track' })).toBeVisible();
  await expect(popup.getByLabel('Audio track').locator('option:checked')).toHaveText('English original');
  await expect(popup.getByText('Remembered:')).toBeHidden();
});

test('a pick is saved and applies to the next video and after a reload', async ({
  context,
  sites,
  play,
  openPopup,
}) => {
  const page = await context.newPage();
  await page.goto(sites.url('tracks.html?v=one'));
  await play(page);
  await expect.poll(() => currentTrack(page)).toBe('en-orig');
  await page.keyboard.press('g');
  await expect.poll(() => speedOf(page)).toBe(1.8);

  const popup = await openPopup(page);
  await popup.getByLabel('Audio track').selectOption({ label: 'Hindi' });
  await expect.poll(() => currentTrack(page)).toBe('hi-dub');
  await expect(popup.getByText('Remembered: Hindi')).toBeVisible();
  await expect.poll(() => speedOf(page)).toBe(1.8);

  await page.reload();
  await play(page);
  await expect.poll(() => currentTrack(page)).toBe('hi-dub');
  await expect.poll(() => speedOf(page)).toBe(1.8);

  await page.locator('#next').click();
  await play(page);
  await expect.poll(() => currentTrack(page)).toBe('hi-dub-2');
  await expect.poll(() => speedOf(page)).toBe(1.8);
});

test("a change in the page's own menu stays", async ({ context, sites, play, openPopup }) => {
  const page = await context.newPage();
  await page.goto(sites.url('tracks.html?v=one'));
  await play(page);
  const popup = await openPopup(page);
  await popup.getByLabel('Audio track').selectOption({ label: 'Hindi' });
  await expect.poll(() => currentTrack(page)).toBe('hi-dub');
  await page.locator('#menu-es').click();
  await expect.poll(() => currentTrack(page)).toBe('es-dub');
  await playsOn(page);
  expect(await currentTrack(page)).toBe('es-dub');
  const reopened = await openPopup(page);
  await expect(reopened.getByLabel('Audio track').locator('option:checked')).toHaveText('Spanish');
  await expect(reopened.getByText('Remembered: Hindi')).toBeVisible();
});

test('a missing language leaves the video alone', async ({ context, sites, play, openPopup }) => {
  const page = await context.newPage();
  await page.goto(sites.url('tracks.html?v=one'));
  await play(page);
  const popup = await openPopup(page);
  await popup.getByLabel('Audio track').selectOption({ label: 'Tamil' });
  await expect.poll(() => currentTrack(page)).toBe('ta-dub');
  await page.goto(sites.url('tracks.html?v=three'));
  await play(page);
  await expect.poll(() => currentTrack(page)).toBe('en-orig-3');
  await playsOn(page);
  expect(await currentTrack(page)).toBe('en-orig-3');
});

test('a changed API shape hides the section and does not break speed', async ({
  context,
  sites,
  play,
  openPopup,
}) => {
  const page = await context.newPage();
  await page.goto(sites.url('tracks.html?v=one&broken=1'));
  await play(page);
  await page.keyboard.press('d');
  await expect.poll(() => speedOf(page)).toBe(1.1);
  const popup = await openPopup(page);
  await expect(popup.getByRole('heading', { name: 'Audio track' })).toBeHidden();
  await expect(popup.getByLabel('Current speed')).toHaveText('1.1×');
});

test('the failure text appears when the site does not switch', async ({ context, sites, play, openPopup }) => {
  const page = await context.newPage();
  await page.goto(sites.url('tracks.html?v=one&fail=1'));
  await play(page);
  await expect.poll(() => currentTrack(page)).toBe('en-orig');
  const popup = await openPopup(page);
  await popup.getByLabel('Audio track').selectOption({ label: 'Hindi' });
  await expect(popup.getByText('The site did not switch the audio.')).toBeVisible();
  await expect(popup.getByLabel('Audio track').locator('option:checked')).toHaveText('English original');
  expect(await currentTrack(page)).toBe('en-orig');
});

test('an ad delays the saved switch until the player is ready', async ({ context, sites, play, openPopup }) => {
  const first = await context.newPage();
  await first.goto(sites.url('tracks.html?v=one'));
  await play(first);
  const popup = await openPopup(first);
  await popup.getByLabel('Audio track').selectOption({ label: 'Hindi' });
  await expect.poll(() => currentTrack(first)).toBe('hi-dub');

  const page = await context.newPage();
  await page.goto(sites.url('tracks.html?v=one&ad=1'));
  await play(page);
  expect(await currentTrack(page)).toBe('und');
  await page.locator('#ad-end').click();
  await expect.poll(() => currentTrack(page)).toBe('hi-dub');
});

test('forget stops remembering without changing the current video', async ({ context, sites, play, openPopup }) => {
  const page = await context.newPage();
  await page.goto(sites.url('tracks.html?v=one'));
  await play(page);
  const popup = await openPopup(page);
  await popup.getByLabel('Audio track').selectOption({ label: 'Hindi' });
  await expect(popup.getByText('Remembered: Hindi')).toBeVisible();
  await popup.getByRole('button', { name: 'Forget' }).click();
  await expect(popup.getByText('Remembered:')).toBeHidden();
  expect(await currentTrack(page)).toBe('hi-dub');
  await page.locator('#next').click();
  await play(page);
  await expect.poll(() => currentTrack(page)).toBe('en-orig-2');
  await playsOn(page);
  expect(await currentTrack(page)).toBe('en-orig-2');
});
