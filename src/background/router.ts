import * as v from 'valibot';
import type { PrefsPatch } from '../shared/prefs';
import {
  SnapshotSchema,
  ToBackgroundSchema,
  type Command,
  type FrameWelcome,
  type Snapshot,
  type TabView,
  type ToBackground,
  type ToFrame,
} from '../shared/protocol';
import { listenTo } from '../shared/runtime';
import { readPrefs, savePrefs } from './site-prefs';
import { captureTab, isCaptured, releaseTab, updateCaptureLevel, watchCaptures } from './tab-capture';
import { focusedFrame, setFocusedFrame } from './tab-focus';
import { broadcast, siteOf, siteOfTab } from './tabs';

type Frame = { tabId: number; frameId: number; site: string };

const frameOf = (sender: chrome.runtime.MessageSender): Frame => {
  const { tab, frameId } = sender;
  if (tab?.id === undefined || frameId === undefined) throw new Error('Message has no source frame');
  return { tabId: tab.id, frameId, site: siteOf(tab.url) };
};

async function moveFocus(tabId: number, frameId: number | null): Promise<void> {
  await setFocusedFrame(tabId, frameId);
  await broadcast(tabId, { to: 'frame', type: 'frame.focus', frameId });
}

async function runInFocusedFrame(tabId: number, command: Command | null): Promise<Snapshot | null> {
  const frameId = await focusedFrame(tabId);
  if (frameId === null) return null;
  const message: ToFrame = { to: 'frame', type: 'frame.run', command };
  const reply = await chrome.tabs.sendMessage(tabId, message, { frameId }).catch(async () => {
    await moveFocus(tabId, null);
    return null;
  });
  return v.parse(v.nullable(SnapshotSchema), reply);
}

async function viewTab(tabId: number): Promise<TabView> {
  const site = await siteOfTab(tabId);
  const snapshot = await runInFocusedFrame(tabId, null);
  return {
    site,
    prefs: await readPrefs(site),
    snapshot,
    captured: await isCaptured(tabId),
    focusedFrameId: await focusedFrame(tabId),
  };
}

async function welcome({ tabId, frameId, site }: Frame): Promise<FrameWelcome> {
  if (frameId === 0 || (await focusedFrame(tabId)) === frameId) await moveFocus(tabId, null);
  return {
    frameId,
    focusedFrameId: await focusedFrame(tabId),
    prefs: await readPrefs(site),
    captured: await isCaptured(tabId),
  };
}

async function reportActive({ tabId, frameId }: Frame, active: boolean): Promise<void> {
  if (active) await moveFocus(tabId, frameId);
  else if ((await focusedFrame(tabId)) === frameId) await moveFocus(tabId, null);
}

async function saveForTab(tabId: number, patch: PrefsPatch): Promise<TabView> {
  const prefs = await savePrefs(await siteOfTab(tabId), patch);
  await broadcast(tabId, { to: 'frame', type: 'frame.prefs', prefs });
  await updateCaptureLevel(tabId);
  return viewTab(tabId);
}

async function handle(message: ToBackground, sender: chrome.runtime.MessageSender): Promise<unknown> {
  switch (message.type) {
    case 'frame.ready':
      return welcome(frameOf(sender));
    case 'frame.active':
      return reportActive(frameOf(sender), message.active);
    case 'frame.save':
      await savePrefs(frameOf(sender).site, message.patch);
      return;
    case 'frame.forward':
      await runInFocusedFrame(frameOf(sender).tabId, message.command);
      return;
    case 'popup.open':
      return viewTab(message.tabId);
    case 'popup.save':
      return saveForTab(message.tabId, message.patch);
    case 'popup.capture':
      await captureTab(message.tabId);
      return viewTab(message.tabId);
    case 'popup.release':
      await releaseTab(message.tabId);
      return viewTab(message.tabId);
  }
}

export function startRouter(): void {
  listenTo('background', ToBackgroundSchema, (message, sender, respond) => {
    void handle(message, sender).then(respond, (error: unknown) => {
      respond();
      throw error;
    });
    return true;
  });
  chrome.tabs.onRemoved.addListener((tabId) => void setFocusedFrame(tabId, null));
  watchCaptures();
}
