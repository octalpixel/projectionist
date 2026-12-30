import { createHash } from 'node:crypto';
import { realpathSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, expect, test as base, type BrowserContext, type FrameLocator, type Page, type Worker } from '@playwright/test';
import { startFixtureServer } from './fixtures/server';

const EXTENSION = join(import.meta.dirname, '..', '.output', 'chrome-mv3');

const extensionId = (directory: string): string => {
  const hash = createHash('sha256').update(realpathSync(directory)).digest('hex').slice(0, 32);
  return Array.from(hash, (digit) => String.fromCharCode(97 + Number.parseInt(digit, 16))).join('');
};

const isExtensionWorker = (worker: Worker): boolean => worker.url().startsWith('chrome-extension:');

const extensionWorker = async (context: BrowserContext): Promise<Worker> =>
  context.serviceWorkers().findLast(isExtensionWorker) ??
  (await context.waitForEvent('serviceworker', isExtensionWorker));

type Sites = { url(path: string): string; otherUrl(path: string): string };

type TestFixtures = {
  autoplay: boolean;
  localTracks: boolean;
  context: BrowserContext;
  background: Worker;
  openPopup(page: Page): Promise<Page>;
  play(page: Page, selector?: string): Promise<void>;
};

export const test = base.extend<TestFixtures, { sites: Sites }>({
  sites: [
    async ({}, use) => {
      const server = await startFixtureServer();
      await use({
        url: (path) => `http://127.0.0.1:${server.port}/${path}`,
        otherUrl: (path) => `http://localhost:${server.port}/${path}`,
      });
      await server.close();
    },
    { scope: 'worker' },
  ],
  autoplay: [true, { option: true }],
  localTracks: [false, { option: true }],
  context: async ({ autoplay, localTracks }, use) => {
    const context = await chromium.launchPersistentContext('', {
      channel: 'chromium',
      args: [
        `--disable-extensions-except=${EXTENSION}`,
        `--load-extension=${EXTENSION}`,
        ...(autoplay ? ['--autoplay-policy=no-user-gesture-required'] : []),
        ...(localTracks ? ['--enable-blink-features=AudioVideoTracks', '--allow-file-access-from-files'] : []),
        '--mute-audio',
        `--allowlisted-extension-id=${extensionId(EXTENSION)}`,
      ],
    });
    const pageErrors: string[] = [];
    context.on('weberror', (error) => pageErrors.push(String(error.error().stack)));
    await use(context);
    await context.close();
    expect(pageErrors).toEqual([]);
  },
  background: async ({ context }, use) => {
    await use(await extensionWorker(context));
  },
  play: async ({ background }, use) => {
    await use(async (page, selector = 'video') => {
      await page.locator(selector).evaluate((video: HTMLVideoElement) => video.play());
      await page.bringToFront();
      await expect
        .poll(() =>
          background.evaluate(async () => {
            const [tab] = await chrome.tabs.query({ active: true });
            if (tab?.id === undefined) return null;
            const key = `focus:${tab.id}`;
            const stored = (await chrome.storage.session.get(key))[key];
            return typeof stored === 'number' ? stored : null;
          }),
        )
        .not.toBeNull();
    });
  },
  openPopup: async ({ context }, use) => {
    await use(async (page) => {
      await page.bringToFront();
      const background = await extensionWorker(context);
      const tab = await background.evaluate(async () => {
        const [active] = await chrome.tabs.query({ active: true });
        return active;
      });
      const popup = await context.newPage();
      await popup.addInitScript((target) => {
        const query = chrome.tabs.query.bind(chrome.tabs);
        chrome.tabs.query = ((filter: chrome.tabs.QueryInfo) =>
          filter.active ? Promise.resolve([target]) : query(filter)) as typeof chrome.tabs.query;
      }, tab);
      await popup.goto(new URL('/popup.html', background.url()).href);
      return popup;
    });
  },
});

export const speedOf = (page: Page | FrameLocator, selector = 'video'): Promise<number> =>
  page.locator(selector).evaluate((video: HTMLVideoElement) => video.playbackRate);

export const playsOn = async (page: Page | FrameLocator): Promise<void> => {
  const time = (): Promise<number> => page.locator('video').evaluate((video: HTMLVideoElement) => video.currentTime);
  const from = await time();
  await expect.poll(time).toBeGreaterThan(from + 0.6);
};

export type Grid = number[][];

export const brightnessGrid = async (page: Page, selector: string): Promise<Grid> => {
  const image = await page.locator(selector).screenshot();
  return page.evaluate(async (base64) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${base64}`)).blob());
    const canvas = new OffscreenCanvas(32, 18);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('No canvas');
    context.drawImage(bitmap, 0, 0, 32, 18);
    const { data } = context.getImageData(0, 0, 32, 18);
    const brightness = (x: number, y: number): number =>
      [0, 1, 2].reduce((sum, channel) => sum + (data[(y * 32 + x) * 4 + channel] ?? 0), 0) / 3;
    return Array.from({ length: 18 }, (_row, y) => Array.from({ length: 32 }, (_column, x) => brightness(x, y)));
  }, image.toString('base64'));
};

export const shownText = async (page: Page): Promise<string> => {
  const session = await page.context().newCDPSession(page);
  const { nodes } = await session.send('Accessibility.getFullAXTree');
  await session.detach();
  return nodes.map((node) => String(node.name?.value ?? '')).join('\n');
};

export const pauseAt = async (page: Page | FrameLocator, time: number): Promise<void> => {
  await page.locator('video').evaluate(
    (video: HTMLVideoElement, target) =>
      new Promise((resolve) => {
        video.pause();
        video.addEventListener('seeked', resolve, { once: true });
        video.currentTime = target;
      }),
    time,
  );
};

export const recordFrames = (page: Page | FrameLocator): Promise<void> =>
  page.locator('video').evaluate((video: HTMLVideoElement) => {
    window.frameTimes = [];
    const record = (_now: number, { mediaTime }: VideoFrameCallbackMetadata): void => {
      window.frameTimes.push(mediaTime);
      video.requestVideoFrameCallback(record);
    };
    video.requestVideoFrameCallback(record);
  });

export const frameTimes = (page: Page | FrameLocator): Promise<number[]> =>
  page.locator('html').evaluate(() => window.frameTimes);

export const lastFrame = async (page: Page | FrameLocator): Promise<number> => (await frameTimes(page)).at(-1) ?? 0;

const loudestPitch = (page: Page): Promise<number> =>
  page.locator('video').evaluate(async (video: HTMLVideoElement) => {
    const stream = video.captureStream();
    if (stream.getAudioTracks().length === 0) return 0;
    const context = new AudioContext();
    const analyser = context.createAnalyser();
    analyser.fftSize = 4096;
    context.createMediaStreamSource(stream).connect(analyser);
    for (let count = 0; count < 20; count += 1) await new Promise(requestAnimationFrame);
    const levels = new Uint8Array(analyser.frequencyBinCount);
    analyser.getByteFrequencyData(levels);
    await context.close();
    return (levels.indexOf(Math.max(...levels)) * context.sampleRate) / analyser.fftSize;
  });

export const hears = (page: Page, pitch: number): Promise<void> =>
  expect.poll(async () => Math.abs((await loudestPitch(page)) - pitch), { timeout: 10_000 }).toBeLessThan(30);

export { expect };
