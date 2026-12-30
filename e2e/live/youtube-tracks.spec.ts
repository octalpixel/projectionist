import type { Page } from '@playwright/test';
import { expect, playsOn, speedOf, test } from '../toolkit';

const FIRST = 'iogcY_4xGjo';
const SECOND = '0e3GPea1Tyg';
const THIRD = 'erLbbextvlY';

type PlayerState = {
  id: string | null;
  language: string | null;
  time: number;
  rate: number;
  videoId: string | null;
};

const readPlayer = (): PlayerState => {
  const player = document.querySelector('#movie_player');
  const video = document.querySelector('video');
  if (!(player instanceof HTMLElement) || !(video instanceof HTMLVideoElement)) {
    return { id: null, language: null, time: 0, rate: 1, videoId: null };
  }
  const getAudioTrack = Reflect.get(player, 'getAudioTrack');
  const getVideoData = Reflect.get(player, 'getVideoData');
  const track = typeof getAudioTrack === 'function' ? Reflect.apply(getAudioTrack, player, []) : null;
  const data = typeof getVideoData === 'function' ? Reflect.apply(getVideoData, player, []) : null;
  const id = typeof track === 'object' && track !== null ? Reflect.get(track, 'id') : null;
  const getLanguageInfo =
    typeof track === 'object' && track !== null ? Reflect.get(track, 'getLanguageInfo') : null;
  const info = typeof getLanguageInfo === 'function' ? Reflect.apply(getLanguageInfo, track, []) : null;
  const language = typeof info === 'object' && info !== null ? Reflect.get(info, 'id') : null;
  const videoId = typeof data === 'object' && data !== null ? Reflect.get(data, 'video_id') : null;
  return {
    id: typeof id === 'string' ? id : null,
    language: typeof language === 'string' ? language : null,
    time: video.currentTime,
    rate: video.playbackRate,
    videoId: typeof videoId === 'string' ? videoId : null,
  };
};

const playerState = (page: Page): Promise<PlayerState> => page.evaluate(readPlayer);

const ready = async (page: Page): Promise<void> => {
  await page.waitForFunction(() => {
    const player = document.querySelector('#movie_player');
    if (!(player instanceof HTMLElement)) return false;
    const getAvailableAudioTracks = Reflect.get(player, 'getAvailableAudioTracks');
    const getAudioTrack = Reflect.get(player, 'getAudioTrack');
    if (typeof getAvailableAudioTracks !== 'function' || typeof getAudioTrack !== 'function') return false;
    const tracks = Reflect.apply(getAvailableAudioTracks, player, []);
    const track = Reflect.apply(getAudioTrack, player, []);
    const id = typeof track === 'object' && track !== null ? Reflect.get(track, 'id') : null;
    return Array.isArray(tracks) && tracks.length > 1 && typeof id === 'string' && id !== 'und' && !player.classList.contains('ad-showing');
  });
};

const optionValue = async (popup: Page, name: string): Promise<string> => {
  const value = await popup.getByLabel('Audio track').locator('option', { hasText: name }).getAttribute('value');
  if (value === null) throw new Error(`No audio track named ${name}`);
  return value;
};

test('a dub chosen in the popup stays across YouTube navigation and keeps the speed', async ({
  context,
  openPopup,
}) => {
  const page = await context.newPage();
  await page.goto(`https://www.youtube.com/watch?v=${FIRST}`, { waitUntil: 'domcontentloaded' });
  await page.locator('video').evaluate((video: HTMLVideoElement) => video.play());
  await ready(page);
  await page.keyboard.press('g');
  await expect.poll(() => speedOf(page)).toBe(1.8);

  const popup = await openPopup(page);
  await expect(popup.getByRole('heading', { name: 'Audio track' })).toBeVisible();
  await popup.getByLabel('Audio track').selectOption(await optionValue(popup, 'Hindi'));
  await expect.poll(async () => (await playerState(page)).language).toBe('hi.3');
  const afterSwitch = await playerState(page);
  await expect.poll(async () => (await playerState(page)).time).toBeGreaterThan(afterSwitch.time);
  expect((await playerState(page)).rate).toBe(1.8);

  await page.bringToFront();
  await page.waitForFunction(() => {
    const app = document.querySelector('ytd-app');
    return app !== null && typeof Reflect.get(app, 'fire') === 'function';
  });
  await page.evaluate((videoId) => {
    const url = `/watch?v=${videoId}`;
    const webCommandMetadata = { url, webPageType: 'WEB_PAGE_TYPE_WATCH', rootVe: 3832 };
    const endpoint = { commandMetadata: { webCommandMetadata }, watchEndpoint: { videoId } };
    const app = document.querySelector('ytd-app');
    if (app) Reflect.apply(Reflect.get(app, 'fire'), app, ['yt-navigate', { endpoint }]);
  }, SECOND);
  await expect.poll(async () => (await playerState(page)).videoId).toBe(SECOND);
  await ready(page);
  await expect.poll(async () => (await playerState(page)).language).toBe('hi.3');
  expect((await playerState(page)).rate).toBe(1.8);
});

test("a track chosen with YouTube's own API stays", async ({ context, openPopup }) => {
  const page = await context.newPage();
  await page.goto(`https://www.youtube.com/watch?v=${THIRD}`, { waitUntil: 'domcontentloaded' });
  await page.locator('video').evaluate((video: HTMLVideoElement) => video.play());
  await ready(page);

  const popup = await openPopup(page);
  await popup.getByLabel('Audio track').selectOption(await optionValue(popup, 'Spanish'));
  await expect.poll(async () => (await playerState(page)).language).toBe('es.3');

  await page.evaluate(() => {
    const player = document.querySelector('#movie_player');
    if (!(player instanceof HTMLElement)) return;
    const getAvailableAudioTracks = Reflect.get(player, 'getAvailableAudioTracks');
    const setAudioTrack = Reflect.get(player, 'setAudioTrack');
    if (typeof getAvailableAudioTracks !== 'function' || typeof setAudioTrack !== 'function') return;
    const tracks = Reflect.apply(getAvailableAudioTracks, player, []);
    if (!Array.isArray(tracks)) return;
    const original = tracks.find((track) => {
      if (typeof track !== 'object' || track === null) return false;
      const getLanguageInfo = Reflect.get(track, 'getLanguageInfo');
      if (typeof getLanguageInfo !== 'function') return false;
      const info = Reflect.apply(getLanguageInfo, track, []);
      return typeof info === 'object' && info !== null && Reflect.get(info, 'id') === 'en.4';
    });
    if (original) Reflect.apply(setAudioTrack, player, [original]);
  });
  await expect.poll(async () => (await playerState(page)).language).toBe('en.4');
  await playsOn(page);
  expect((await playerState(page)).language).toBe('en.4');
});

test('an embed on a local page can change the audio track', async ({
  context,
  sites,
  openPopup,
  background,
}) => {
  const page = await context.newPage();
  await page.goto(sites.url('tracks-embed.html'));
  const frame = page.frameLocator('#embed');
  await frame.locator('video').waitFor();
  await expect
    .poll(async () => {
      const embed = page.frames().find((item) => item.url().includes('/embed/'));
      if (!embed) return false;
      return embed.evaluate(() => {
        const player = document.querySelector('#movie_player');
        const video = document.querySelector('video');
        if (player instanceof HTMLElement) {
          const playVideo = Reflect.get(player, 'playVideo');
          if (typeof playVideo === 'function') Reflect.apply(playVideo, player, []);
        }
        if (video instanceof HTMLVideoElement) void video.play();
        return video instanceof HTMLVideoElement && !video.paused;
      });
    })
    .toBe(true);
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
  await expect
    .poll(async () => {
      const embed = page.frames().find((item) => item.url().includes('/embed/'));
      return embed ? embed.evaluate(readPlayer).then((state) => state.language) : null;
    })
    .toMatch(/^[a-z].+\.\d+$/);

  const popup = await openPopup(page);
  await expect(popup.getByRole('heading', { name: 'Audio track' })).toBeVisible();
  await popup.getByLabel('Audio track').selectOption(await optionValue(popup, 'Arabic'));
  await expect
    .poll(async () => {
      const embed = page.frames().find((item) => item.url().includes('/embed/'));
      return embed ? embed.evaluate(readPlayer).then((state) => state.language) : null;
    })
    .toBe('ar.3');
});
