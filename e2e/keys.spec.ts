import { expect, speedOf, test } from './toolkit';

test('typing never changes the speed', async ({ context, sites, play }) => {
  const page = await context.newPage();
  await page.goto(sites.url('typing.html'));
  await play(page);
  for (const field of ['#input', '#textarea']) {
    await page.locator(field).click();
    await page.keyboard.press('s');
    await expect(page.locator(field)).toHaveValue('s');
  }
  await page.locator('#editable').click();
  await page.keyboard.press('s');
  await expect(page.locator('#editable')).toHaveText('s');

  await page.evaluate(() => window.closedRoot.querySelector('input')!.focus());
  await page.keyboard.press('s');
  await expect.poll(() => page.evaluate(() => window.closedRoot.querySelector('input')!.value)).toBe('s');
  expect(await speedOf(page)).toBe(1);

  await page.locator('#range').focus();
  await page.keyboard.press('s');
  await expect.poll(() => speedOf(page)).toBe(0.9);
});

test('the page gets the keys when it has no media', async ({ context, sites }) => {
  const page = await context.newPage();
  await page.goto(sites.url('empty.html'));
  await page.keyboard.press('s');
  expect(await page.evaluate(() => window.seen)).toEqual(['KeyS']);
});

test('the page gets only the keys that are not ours', async ({ context, sites, play }) => {
  const page = await context.newPage();
  await page.goto(sites.url('keys.html'));
  await play(page);
  await page.keyboard.press('d');
  await page.keyboard.press('Shift+D');
  await page.keyboard.press('q');
  await expect.poll(() => speedOf(page)).toBe(1.1);
  expect(await page.evaluate(() => window.seen)).toEqual([
    'ShiftLeft',
    'KeyD',
    'up:KeyD',
    'up:ShiftLeft',
    'KeyQ',
    'up:KeyQ',
  ]);
});

test('skip keys move ten seconds and stay inside the video', async ({ context, sites, play }) => {
  const page = await context.newPage();
  await page.goto(sites.url('single.html'));
  await play(page);
  await page.locator('video').evaluate((video: HTMLVideoElement) => video.pause());
  const time = () => page.locator('video').evaluate((video: HTMLVideoElement) => video.currentTime);
  const start = await time();
  await page.keyboard.press('x');
  await expect.poll(time).toBeCloseTo(start + 10, 1);
  await page.keyboard.press('z');
  await expect.poll(time).toBeCloseTo(start, 1);
  await page.keyboard.press('z');
  await expect.poll(time).toBe(0);
});

test('the badge is visible above a fullscreen video, then disappears', async ({ context, sites, play }) => {
  const page = await context.newPage();
  await page.goto(sites.url('single.html'));
  await play(page);
  await page.locator('video').evaluate((video: HTMLVideoElement) => {
    video.controls = false;
    return video.requestFullscreen();
  });
  await page.waitForFunction(() => document.fullscreenElement !== null && innerWidth > 0);
  await page.locator('video').evaluate((video: HTMLVideoElement) => {
    video.pause();
    video.style.objectPosition = '0 2000px';
  });
  const clip = { x: 0, y: 0, width: 120, height: 60 };
  const before = await page.screenshot({ clip });
  await page.keyboard.press('g');
  expect(await page.screenshot({ clip })).not.toEqual(before);
  await expect.poll(async () => (await page.screenshot({ clip })).equals(before)).toBe(true);
});

test('the page gets the keys back when a frame leaves its video', async ({ context, sites }) => {
  const page = await context.newPage();
  await page.goto(sites.url(`frame-host.html?${sites.otherUrl('single.html')}`));
  const frame = page.frameLocator('iframe');
  await frame.locator('video').evaluate((video: HTMLVideoElement) => video.play());
  await page.locator('#label').click();
  await expect
    .poll(async () => {
      await page.keyboard.press('d');
      return speedOf(frame);
    })
    .toBeGreaterThan(1);
  await page.locator('iframe').evaluate((element: HTMLIFrameElement, address) => {
    element.src = address;
  }, sites.otherUrl('empty.html'));
  await expect(frame.getByText('No media')).toBeVisible();
  await page.evaluate(() => {
    window.seen = [];
    window.addEventListener('keydown', ({ code }) => window.seen.push(code));
  });
  await expect
    .poll(async () => {
      await page.keyboard.press('d');
      return page.evaluate(() => window.seen.length);
    })
    .toBeGreaterThan(0);
});
