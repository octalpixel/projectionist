import * as v from 'valibot';
import type { PrefsPatch } from '../shared/prefs';
import { TabViewSchema, type Command, type TabView, type ToBackground } from '../shared/protocol';
import { soundPanel } from '../sound/panel';
import { speedPanel } from '../speed/panel';
import { tracksPanel } from '../tracks/panel';
import './popup.css';

type State = 'active' | 'empty' | 'off' | 'blocked';

const MESSAGES: Record<State, string> = {
  active: '',
  empty: 'No video found. Play a video, then open this again.',
  off: 'Off for this site.',
  blocked: 'Chrome does not allow extensions on this page.',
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

export async function openPopup(): Promise<void> {
  const site = find('h1', HTMLHeadingElement);
  const power = find('[role="switch"]', HTMLInputElement);
  const message = find('.message', HTMLParagraphElement);
  const show = (state: State): void => {
    document.body.dataset.state = state;
    message.textContent = MESSAGES[state];
  };

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id === undefined || !/^(https?|file):/.test(tab.url ?? '')) return show('blocked');
  const tabId = tab.id;

  const ask = async (request: ToBackground): Promise<void> => {
    const view = v.parse(TabViewSchema, await chrome.runtime.sendMessage(request));
    site.textContent = view.site;
    power.checked = view.prefs.enabled;
    if (view.snapshot) for (const panel of panels) panel.update(view.snapshot, view);
    show(stateOf(view));
  };

  const run = (command: Command): void => void ask({ type: 'popup.run', tabId, command });
  const save = (patch: PrefsPatch): void => void ask({ type: 'popup.save', tabId, patch });
  const capture = (): void => void ask({ type: 'popup.capture', tabId });
  const release = (): void => void ask({ type: 'popup.release', tabId });
  const panels = [speedPanel(run), soundPanel({ save, capture, release }), tracksPanel(run, save)];
  find('main', HTMLElement).append(...panels.map((panel) => panel.element));
  power.addEventListener('change', () => save({ enabled: power.checked }));

  await ask({ type: 'popup.open', tabId });
}
