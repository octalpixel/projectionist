import * as v from 'valibot';
import type { ToOffscreen } from '../shared/protocol';
import { levelOf } from '../sound';
import { createQueue } from './queue';
import { readPrefs } from './site-prefs';
import { broadcast, siteOf, siteOfTab } from './tabs';

const PAGE = 'offscreen.html';
const CAPTURE = 'capture:';
const WindowStateSchema = v.optional(v.picklist(['normal', 'maximized']));

const inOrder = createQueue();

const captureKey = (tabId: number) => `${CAPTURE}${tabId}`;
const windowKey = (tabId: number) => `window:${tabId}`;

const readSession = async (key: string): Promise<unknown> => (await chrome.storage.session.get(key))[key];

const tellOffscreen = (message: ToOffscreen): Promise<boolean> => chrome.runtime.sendMessage(message);

const hasOffscreenPage = async (): Promise<boolean> =>
  (await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] })).length > 0;

export const isCaptured = async (tabId: number): Promise<boolean> =>
  (await readSession(captureKey(tabId))) !== undefined;

const closeUnusedOffscreenPage = async (): Promise<void> => {
  const stored = Object.keys(await chrome.storage.session.get(null));
  if (stored.some((key) => key.startsWith(CAPTURE))) return;
  if (await hasOffscreenPage()) await chrome.offscreen.closeDocument();
};

export const captureTab = (tabId: number): Promise<void> =>
  inOrder(async () => {
    if (await isCaptured(tabId)) return;
    const site = await siteOfTab(tabId);
    const streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tabId });
    if (!(await hasOffscreenPage())) {
      await chrome.offscreen.createDocument({
        url: PAGE,
        reasons: ['USER_MEDIA', 'AUDIO_PLAYBACK'],
        justification: 'Play the boosted sound of a captured tab.',
      });
    }
    const started = await tellOffscreen({
      to: 'offscreen',
      type: 'offscreen.start',
      tabId,
      streamId,
      level: levelOf(await readPrefs(site)),
    });
    if (!started) return closeUnusedOffscreenPage();
    await chrome.storage.session.set({ [captureKey(tabId)]: site });
    await broadcast(tabId, { to: 'frame', type: 'frame.captured', captured: true });
  });

export const releaseTab = (tabId: number): Promise<void> =>
  inOrder(async () => {
    if (!(await isCaptured(tabId))) return;
    if (await hasOffscreenPage()) await tellOffscreen({ to: 'offscreen', type: 'offscreen.stop', tabId });
    await chrome.storage.session.remove(captureKey(tabId));
    await broadcast(tabId, { to: 'frame', type: 'frame.captured', captured: false });
    await closeUnusedOffscreenPage();
  });

export const updateCaptureLevel = (tabId: number): Promise<void> =>
  inOrder(async () => {
    if (!(await isCaptured(tabId))) return;
    const level = levelOf(await readPrefs(await siteOfTab(tabId)));
    await tellOffscreen({ to: 'offscreen', type: 'offscreen.level', tabId, level });
  });

async function matchWindow({ tabId, fullscreen }: chrome.tabCapture.CaptureInfo): Promise<void> {
  const { windowId } = await chrome.tabs.get(tabId);
  const { state } = await chrome.windows.get(windowId);
  if (fullscreen && state !== 'fullscreen') {
    await chrome.storage.session.set({ [windowKey(tabId)]: state });
    await chrome.windows.update(windowId, { state: 'fullscreen' });
  }
  if (fullscreen) return;
  const before = v.parse(WindowStateSchema, await readSession(windowKey(tabId)));
  if (!before) return;
  await chrome.storage.session.remove(windowKey(tabId));
  await chrome.windows.update(windowId, { state: before });
}

export function watchCaptures(): void {
  chrome.tabs.onRemoved.addListener((tabId) => void releaseTab(tabId));
  chrome.tabs.onUpdated.addListener(async (tabId, { url }) => {
    if (url === undefined) return;
    const site = await readSession(captureKey(tabId));
    if (site !== undefined && site !== siteOf(url)) await releaseTab(tabId);
  });
  chrome.tabCapture.onStatusChanged.addListener((info) => {
    if (info.status === 'active') void inOrder(() => matchWindow(info));
    if (info.status === 'stopped' || info.status === 'error') void releaseTab(info.tabId);
  });
}
