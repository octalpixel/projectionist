import * as v from 'valibot';
import type { PrefsPatch } from '../shared/prefs';
import {
  SnapshotSchema,
  TabViewSchema,
  type Command,
  type TabView,
  type ToBackground,
  type ToFrame,
} from '../shared/protocol';
import { picturePanel } from '../picture/panel';
import { playbackPanel } from '../playback/panel';
import { soundPanel } from '../sound/panel';
import { speedPanel } from '../speed/panel';
import { subtitlesPanel } from '../subtitles/panel';
import { tracksPanel } from '../tracks/panel';
import '../shared/look.css';
import './popup.css';

type State = 'active' | 'empty' | 'off' | 'blocked' | 'files';

const MESSAGES: Record<State, string> = {
  active: '',
  empty: 'No video found. Play a video, then open this again.',
  off: 'Off for this site.',
  blocked: 'Chrome does not allow extensions on this page.',
  files: 'To use this on local files, turn on "Allow access to file URLs" for Projectionist in chrome://extensions.',
};

const find = <T extends Element>(selector: string, type: new () => T): T => {
  const element = document.querySelector(selector);
  if (!(element instanceof type)) throw new Error(`The popup has no ${selector}`);
  return element;
};

const stateOf = ({ prefs, snapshot }: TabView): State => {
  if (!prefs.enabled) return 'off';
  return snapshot ? 'active' : 'empty';
};

const PLAYER = chrome.runtime.getURL('player.html');

const SITE_NAMES: Record<string, string> = { 'file:': 'Local files', 'player:': 'Video player' };

async function openPlayer(): Promise<void> {
  const [open] = await chrome.tabs.query({ url: PLAYER });
  if (open?.id === undefined) await chrome.tabs.create({ url: PLAYER });
  else {
    await chrome.tabs.update(open.id, { active: true });
    await chrome.windows.update(open.windowId, { focused: true });
  }
  window.close();
}

export async function openPopup(): Promise<void> {
  const site = find('h1', HTMLHeadingElement);
  const power = find('[role="switch"]', HTMLInputElement);
  const message = find('.message', HTMLParagraphElement);
  const error = find('.error', HTMLParagraphElement);
  find('.player', HTMLButtonElement).addEventListener('click', () => void openPlayer());
  const show = (state: State): void => {
    document.body.dataset.state = state;
    message.textContent = MESSAGES[state];
  };

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const isReachable = tab?.url === PLAYER || /^(https?|file):/.test(tab?.url ?? '');
  if (tab?.id === undefined || !isReachable) return show('blocked');
  const tabId = tab.id;
  if (tab.url?.startsWith('file:') && !(await chrome.extension.isAllowedFileSchemeAccess())) return show('files');

  let focusedFrameId: number | null = null;

  const request = async (message: ToBackground): Promise<TabView> =>
    v.parse(TabViewSchema, await chrome.runtime.sendMessage(message));

  const render = (view: TabView): void => {
    focusedFrameId = view.focusedFrameId;
    site.textContent = SITE_NAMES[view.site] ?? view.site;
    power.checked = view.prefs.enabled;
    power.hidden = view.site === 'player:' && view.prefs.enabled;
    if (view.snapshot) for (const panel of panels) panel.update(view.snapshot, view);
    error.textContent = view.snapshot?.error ?? '';
    error.hidden = error.textContent === '';
    show(stateOf(view));
  };

  const ask = async (message: ToBackground): Promise<void> => render(await request(message));

  const runInFrame = async (command: Command, frameId: number): Promise<void> => {
    const message: ToFrame = { to: 'frame', type: 'frame.run', command };
    const reply = await chrome.tabs.sendMessage(tabId, message, { frameId }).catch(() => null);
    const snapshot = v.parse(v.nullable(SnapshotSchema), reply);
    const view = await request({ to: 'background', type: 'popup.open', tabId });
    render({ ...view, snapshot: snapshot ?? view.snapshot });
  };

  const run = (command: Command): void => {
    if (focusedFrameId !== null) void runInFrame(command, focusedFrameId);
  };
  const save = (patch: PrefsPatch): void => void ask({ to: 'background', type: 'popup.save', tabId, patch });
  const capture = (): void => void ask({ to: 'background', type: 'popup.capture', tabId });
  const release = (): void => void ask({ to: 'background', type: 'popup.release', tabId });
  const panels = [
    speedPanel(run),
    soundPanel({ save, capture, release }),
    tracksPanel(run, save),
    playbackPanel(run),
    picturePanel(run),
    subtitlesPanel(run, save),
  ];
  find('main', HTMLElement).append(...panels.map((panel) => panel.element));
  power.addEventListener('change', () => save({ enabled: power.checked }));

  await ask({ to: 'background', type: 'popup.open', tabId });
}
