import { expect, speedOf, test } from './toolkit';

test('a shortcut changes only the last video played or pressed', async ({ context, sites, play }) => {
  const page = await context.newPage();
  await page.goto(sites.url('two.html'));
  await play(page, '#one');
  await play(page, '#two');
  await page.keyboard.press('d');
  await expect.poll(() => speedOf(page, '#two')).toBe(1.1);
  expect(await speedOf(page, '#one')).toBe(1);

  await page.locator('#one').click({ position: { x: 40, y: 40 } });
  await page.keyboard.press('g');
  await expect.poll(() => speedOf(page, '#one')).toBe(1.8);
  expect(await speedOf(page, '#two')).toBe(1.1);
});

test('a shortcut in the top page controls a video in a cross-origin frame', async ({ context, sites }) => {
  const page = await context.newPage();
  await page.goto(sites.url(`frame-host.html?${sites.otherUrl('single.html')}`));
  const frame = page.frameLocator('iframe');
  await frame.locator('video').evaluate((video: HTMLVideoElement) => video.play());
  await page.locator('#label').click();
  await expect
    .poll(async () => {
      await page.keyboard.press('g');
      return speedOf(frame);
    })
    .toBe(1.8);
  await page.keyboard.press('d');
  await expect.poll(() => speedOf(frame)).toBe(1.9);
});

test('a shortcut in a late cross-origin frame controls the video in the top page', async ({
  context,
  sites,
  play,
}) => {
  const page = await context.newPage();
  await page.goto(sites.url('single.html'));
  await play(page);
  await page.evaluate((src) => {
    const frame = document.createElement('iframe');
    frame.src = src;
    document.body.append(frame);
  }, sites.otherUrl('frame-empty.html'));
  await page.frameLocator('iframe').locator('#label').click();
  await expect
    .poll(async () => {
      await page.keyboard.press('d');
      return speedOf(page);
    })
    .toBeGreaterThan(1);
});

for (const kind of ['closed', 'late']) {
  test(`a video in a ${kind} shadow root is found`, async ({ context, sites }) => {
    const page = await context.newPage();
    await page.goto(sites.url(`shadow-${kind}.html`));
    if (kind === 'late') await page.locator('#attach').click();
    await page.evaluate(() => window.media.play());
    await expect
      .poll(async () => {
        await page.keyboard.press('d');
        return page.evaluate(() => window.media.playbackRate);
      })
      .toBeGreaterThan(1);
  });
}

test('a video in a declarative shadow root gets the saved speed before it plays', async ({
  context,
  sites,
  play,
}) => {
  const first = await context.newPage();
  await first.goto(sites.url('single.html'));
  await play(first);
  await first.keyboard.press('g');
  await expect.poll(() => speedOf(first)).toBe(1.8);
  const page = await context.newPage();
  await page.goto(sites.url('shadow-declarative.html'));
  await expect.poll(() => speedOf(page)).toBe(1.8);
});

test('audio outside the document is found', async ({ context, sites }) => {
  const page = await context.newPage();
  await page.goto(sites.url('audio.html'));
  await page.locator('#start').click();
  await expect
    .poll(async () => {
      await page.keyboard.press('d');
      return page.evaluate(() => window.media.playbackRate);
    })
    .toBeGreaterThan(1);
});

test('a decorative loop is never active', async ({ context, sites, openPopup }) => {
  const page = await context.newPage();
  await page.goto(sites.url('decorative.html'));
  await page.waitForFunction(() => document.querySelector('video')!.currentTime > 0.3);
  const popup = await openPopup(page);
  await expect(popup.getByText('No video found. Play a video, then open this again.')).toBeVisible();
});

test('a removed video leaves nothing to control', async ({ context, sites, play, openPopup }) => {
  const page = await context.newPage();
  await page.goto(sites.url('single.html'));
  await play(page);
  await page.evaluate(() => document.querySelector('video')!.remove());
  const popup = await openPopup(page);
  await expect(popup.getByText('No video found. Play a video, then open this again.')).toBeVisible();
});

test('replaced built-ins do not break speed control', async ({ context, sites, play }) => {
  const page = await context.newPage();
  await page.goto(sites.url('hostile.html'));
  await play(page);
  await page.keyboard.press('d');
  await expect.poll(() => speedOf(page)).toBe(1.1);
});

test('a decorative loop becomes active when the page turns on its sound', async ({ context, sites }) => {
  const page = await context.newPage();
  await page.goto(sites.url('decorative.html'));
  await page.waitForFunction(() => document.querySelector('video')!.currentTime > 0.3);
  await page.locator('video').evaluate((video: HTMLVideoElement) => {
    video.muted = false;
  });
  await expect
    .poll(async () => {
      await page.keyboard.press('g');
      return speedOf(page);
    })
    .toBe(1.8);
});
