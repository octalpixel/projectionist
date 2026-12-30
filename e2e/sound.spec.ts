import type { FrameLocator, Page, Worker } from '@playwright/test';
import { expect, playsOn, test } from './toolkit';

type Place = Page | FrameLocator;

const measureOutput = (): void => {
  const connect = AudioNode.prototype.connect;
  let analyser: AnalyserNode | undefined;
  AudioNode.prototype.connect = function (this: AudioNode, ...args: unknown[]) {
    const [destination] = args;
    if (destination instanceof AudioDestinationNode) {
      analyser = this.context.createAnalyser();
      Reflect.apply(connect, this, [analyser]);
    }
    return Reflect.apply(connect, this, args);
  } as typeof connect;
  const samples = (): number[] => {
    const data = new Float32Array(analyser?.fftSize ?? 1);
    analyser?.getFloatTimeDomainData(data);
    return [...data];
  };
  window.output = {
    rms: () => {
      const data = samples();
      return Math.sqrt(data.reduce((sum, value) => sum + value * value, 0) / data.length);
    },
    peak: () => Math.max(...samples().map(Math.abs)),
  };
};

const outputRms = (place: Place): Promise<number> => place.locator('html').evaluate(() => window.output.rms());
const outputPeak = (place: Place): Promise<number> => place.locator('html').evaluate(() => window.output.peak());

const sourceRms = (place: Place): Promise<number> =>
  place.locator('video').evaluate(async (video: HTMLVideoElement) => {
    const context = new AudioContext();
    const analyser = context.createAnalyser();
    const stream = video.captureStream();
    context.createMediaStreamSource(stream).connect(analyser);
    const data = new Float32Array(analyser.fftSize);
    let readings: number[] = [];
    const isSteady = (): boolean =>
      readings.length === 5 &&
      Math.min(...readings) > 0.005 &&
      Math.max(...readings) < Math.min(...readings) * 1.05;
    while (!isSteady()) {
      const refilled = context.currentTime + analyser.fftSize / context.sampleRate;
      while (context.currentTime < refilled) await new Promise((resolve) => setTimeout(resolve, 10));
      analyser.getFloatTimeDomainData(data);
      const rms = Math.sqrt(data.reduce((sum, value) => sum + value * value, 0) / data.length);
      readings = [...readings, rms].slice(-5);
    }
    for (const track of stream.getTracks()) track.stop();
    await context.close();
    return readings.reduce((sum, value) => sum + value, 0) / readings.length;
  });

const isUntouched = (page: Page): Promise<boolean> =>
  page.locator('video').evaluate((video: HTMLVideoElement) => {
    new AudioContext().createMediaElementSource(video);
    return true;
  });

const setBoost = (popup: Page, boost: string): Promise<void> =>
  popup.getByRole('slider', { name: 'Boost' }).fill(boost);

const saveBoost = (background: Worker, site: string, boost: number): Promise<void> =>
  background.evaluate(([key, value]) => chrome.storage.local.set({ [key]: { boost: value } }), [`site:${site}`, boost] as const);

const isNear = async (place: Place, expected: number): Promise<void> => {
  await expect.poll(async () => Math.abs((await outputRms(place)) / expected - 1)).toBeLessThan(0.1);
};

test.beforeEach(async ({ context }) => {
  await context.addInitScript(measureOutput);
});

test('2x boost doubles the sound, and 100% gives the original sound again', async ({
  context,
  sites,
  openPopup,
  play,
}) => {
  const page = await context.newPage();
  await page.goto(sites.url('single.html'));
  await play(page);
  const original = await sourceRms(page);
  const popup = await openPopup(page);
  await expect(popup.getByLabel('Current boost')).toHaveText('100%');
  await setBoost(popup, '2');
  await expect(popup.getByLabel('Current boost')).toHaveText('200%');
  await isNear(page, original * 2);
  await setBoost(popup, '1');
  await isNear(page, original);
});

test('6x boost of a loud video does not clip', async ({ context, sites, openPopup, play }) => {
  const page = await context.newPage();
  await page.goto(sites.url('tone.html?src=/media/loud.mp4'));
  await play(page);
  await setBoost(await openPopup(page), '6');
  await expect.poll(() => outputPeak(page)).toBeGreaterThan(0.9);
  for (let reading = 0; reading < 20; reading += 1) expect(await outputPeak(page)).toBeLessThanOrEqual(1);
});

test('voice boost lifts quiet speech more than loud speech', async ({ context, sites, openPopup, play }) => {
  const lift = async (source: string): Promise<number> => {
    const page = await context.newPage();
    await page.goto(sites.otherUrl(`tone.html?src=${source}`));
    await play(page);
    const original = await sourceRms(page);
    const voice = (await openPopup(page)).getByRole('switch', { name: 'Voice boost' });
    if (!(await voice.isChecked())) await voice.click();
    await expect.poll(() => outputRms(page)).toBeGreaterThan(original);
    return (await outputRms(page)) / original;
  };
  const quiet = await lift('/media/quiet-voice.mp4');
  expect(quiet).toBeGreaterThan((await lift('/media/loud-voice.mp4')) * 1.2);
});

test('a video in a cross-origin frame is boosted', async ({ context, sites, openPopup }) => {
  const page = await context.newPage();
  await page.goto(sites.url(`frame-host.html?${sites.otherUrl('single.html')}`));
  const frame = page.frameLocator('iframe');
  await frame.locator('video').evaluate((video: HTMLVideoElement) => video.play());
  await playsOn(frame);
  const original = await sourceRms(frame);
  await setBoost(await openPopup(page), '2');
  await isNear(frame, original * 2);
});

test('the boost applies after a reload and to the next video', async ({ context, sites, openPopup, play }) => {
  const page = await context.newPage();
  await page.goto(sites.url('replace.html'));
  await play(page);
  const original = await sourceRms(page);
  await setBoost(await openPopup(page), '2');
  await isNear(page, original * 2);
  await page.reload();
  await play(page);
  await isNear(page, original * 2);
  await page.locator('#replace').click();
  await play(page);
  const next = await sourceRms(page);
  await isNear(page, next * 2);
});

test('a video that Chrome would silence is never touched', async ({ context, sites, openPopup, play, background }) => {
  await saveBoost(background, '127.0.0.1', 2);
  const page = await context.newPage();
  await page.goto(sites.url('single.html'));
  await play(page);
  const original = await sourceRms(page);
  await isNear(page, original * 2);
  await page.locator('video').evaluate((old: HTMLVideoElement, address) => {
    const next = document.createElement('video');
    next.src = address;
    old.replaceWith(next);
    void next.play();
  }, sites.otherUrl('media/plain.mp4'));
  await play(page);
  await playsOn(page);
  const popup = await openPopup(page);
  await expect(popup.getByText('This site blocks boost inside the page.')).toBeVisible();
  await expect(popup.getByRole('button', { name: 'Boost the whole tab' })).toBeVisible();
  expect(await isUntouched(page)).toBe(true);
});

test('a video at 100% is never touched', async ({ context, sites, openPopup, play }) => {
  const page = await context.newPage();
  await page.goto(sites.url('single.html'));
  await play(page);
  await expect((await openPopup(page)).getByRole('button', { name: 'Boost the whole tab' })).toBeHidden();
  expect(await isUntouched(page)).toBe(true);
});

test('a page that processes its own sound keeps it', async ({ context, sites, openPopup, play }) => {
  const page = await context.newPage();
  await page.goto(sites.url('owned.html'));
  await play(page);
  await expect.poll(() => outputRms(page)).toBeGreaterThan(0.01);
  const popup = await openPopup(page);
  await setBoost(popup, '2');
  await expect(popup.getByText('This site blocks boost inside the page.')).toBeVisible();
  expect(await outputRms(page)).toBeGreaterThan(0.01);
});

test('the popup asks for a reload when a boosted video loads media that Chrome silences', async ({
  context,
  sites,
  openPopup,
  play,
}) => {
  const page = await context.newPage();
  await page.goto(sites.url(`tone.html?src=/media/plain.mp4&swap=${sites.otherUrl('media/plain.mp4')}`));
  await play(page);
  const original = await sourceRms(page);
  await setBoost(await openPopup(page), '2');
  await isNear(page, original * 2);
  await page.locator('#swap').click();
  await play(page);
  await playsOn(page);
  await expect((await openPopup(page)).getByText('Reload the page to get its sound back.')).toBeVisible();
});

test.describe('without a click on the page', () => {
  test.use({ autoplay: false });

  test('the video keeps its sound, and the boost starts after a click', async ({
    context,
    sites,
    openPopup,
    background,
  }) => {
    await saveBoost(background, '127.0.0.1', 2);
    const page = await context.newPage();
    await page.goto(sites.url('single.html'));
    await page.locator('video').evaluate((video: HTMLVideoElement) => {
      video.muted = true;
      return video.play();
    });
    const popup = await openPopup(page);
    await expect(popup.getByText('Click the page once to start the boost.')).toBeVisible();
    await page.bringToFront();
    await playsOn(page);
    expect(await outputRms(page)).toBe(0);
    await page.mouse.click(5, 500);
    await page.locator('video').evaluate((video: HTMLVideoElement) => {
      video.muted = false;
    });
    await expect.poll(() => outputRms(page)).toBeGreaterThan(0.05);
  });
});

test('whole-tab boost controls each tab alone and survives a stopped background worker', async ({
  context,
  sites,
  openPopup,
  play,
  background,
}) => {
  await saveBoost(background, '127.0.0.1', 2);
  await saveBoost(background, 'localhost', 3);
  const boostTab = async (address: string): Promise<{ page: Page; popup: Page }> => {
    const page = await context.newPage();
    await page.goto(address);
    await play(page);
    const popup = await openPopup(page);
    await popup.getByRole('button', { name: 'Boost the whole tab' }).click();
    await expect(popup.getByRole('button', { name: 'Stop tab boost' })).toBeVisible();
    return { page, popup };
  };
  const first = await boostTab(sites.url(`tone.html?src=${sites.otherUrl('media/plain.mp4')}`));
  const second = await boostTab(sites.otherUrl(`tone.html?src=${sites.url('media/plain.mp4')}`));

  await first.popup.getByRole('button', { name: 'Stop tab boost' }).click();
  await expect(first.popup.getByRole('button', { name: 'Boost the whole tab' })).toBeVisible();

  const session = await context.newCDPSession(second.page);
  await session.send('ServiceWorker.enable');
  await session.send('ServiceWorker.stopAllWorkers');
  await setBoost(second.popup, '4');
  await expect(second.popup.getByLabel('Current boost')).toHaveText('400%');
  await expect(second.popup.getByRole('button', { name: 'Stop tab boost' })).toBeVisible();

  await second.page.goto(sites.url('single.html'));
  await play(second.page);
  await expect((await openPopup(second.page)).getByRole('button', { name: 'Stop tab boost' })).toBeHidden();
});

test('a boosted tab fills the screen in fullscreen and returns to its window', async ({
  context,
  sites,
  openPopup,
  play,
  background,
}) => {
  await saveBoost(background, '127.0.0.1', 2);
  const page = await context.newPage();
  await page.goto(sites.url(`tone.html?src=${sites.otherUrl('media/plain.mp4')}`));
  await play(page);
  const popup = await openPopup(page);
  await popup.getByRole('button', { name: 'Boost the whole tab' }).click();
  await expect(popup.getByRole('button', { name: 'Stop tab boost' })).toBeVisible();
  await page.bringToFront();
  const windowState = () => background.evaluate(async () => (await chrome.windows.getCurrent()).state);
  const before = await windowState();
  await page.locator('video').evaluate((video) => video.requestFullscreen());
  await expect.poll(windowState).toBe('fullscreen');
  await page.evaluate(() => document.exitFullscreen());
  await expect.poll(windowState).toBe(before);
});

test('whole-tab boost can start again after Chrome closes the page that plays it', async ({
  context,
  sites,
  openPopup,
  play,
  background,
}) => {
  await saveBoost(background, '127.0.0.1', 2);
  const page = await context.newPage();
  await page.goto(sites.url(`tone.html?src=${sites.otherUrl('media/plain.mp4')}`));
  await play(page);
  const popup = await openPopup(page);
  await popup.getByRole('button', { name: 'Boost the whole tab' }).click();
  await expect(popup.getByRole('button', { name: 'Stop tab boost' })).toBeVisible();
  await background.evaluate(() => chrome.offscreen.closeDocument());
  const again = await openPopup(page);
  await expect
    .poll(async () => {
      await again.reload();
      return again.getByRole('button', { name: 'Boost the whole tab' }).isVisible();
    })
    .toBe(true);
  await again.getByRole('button', { name: 'Boost the whole tab' }).click();
  await expect(again.getByRole('button', { name: 'Stop tab boost' })).toBeVisible();
});
