import { button, row, type Panel } from '../popup/elements';
import type { AudioChoice, PrefsPatch } from '../shared/prefs';
import type { Command, Track } from '../shared/protocol';

const HIDDEN =
  'Chrome hides the audio tracks of local files. To choose one here, turn on "Experimental Web Platform features" and restart Chrome. This also turns on other unfinished features.';
const CHROME_SETTING = 'chrome://flags/#enable-experimental-web-platform-features';

const labelOf = ({ kind, label }: Track): string => {
  if (kind === 'original' && !/original/i.test(label)) return `${label} (original)`;
  return kind === 'auto-dub' ? `${label} (auto-dubbed)` : label;
};

const originalFirst = (left: Track, right: Track): number =>
  Number(right.kind === 'original') - Number(left.kind === 'original') || left.label.localeCompare(right.label);

const nameOf = (choice: AudioChoice): string => (choice.type === 'original' ? 'Original language' : choice.name);

export function tracksPanel(run: (command: Command) => void, save: (patch: PrefsPatch) => void): Panel {
  const element = document.createElement('section');
  const heading = document.createElement('h2');
  heading.textContent = 'Audio track';
  const select = document.createElement('select');
  select.ariaLabel = 'Audio track';
  select.addEventListener('change', () => run({ type: 'track.select', id: select.value }));
  const choice = document.createElement('span');
  const remembered = row(choice, button('Forget', () => save({ audio: null })));
  const help = document.createElement('p');
  help.className = 'note';
  help.textContent = HIDDEN;
  const openSetting = button('Open the Chrome setting', () => void chrome.tabs.create({ url: CHROME_SETTING }));
  element.append(heading, help, openSetting, select, remembered);

  return {
    element,
    update({ tracks }, { prefs: { audio } }) {
      const list = tracks === 'hidden-by-chrome' ? null : tracks;
      element.hidden = tracks === null;
      help.hidden = openSetting.hidden = list !== null;
      select.hidden = list === null;
      remembered.hidden = list === null || audio === null;
      if (!list) return;
      const options = list.tracks
        .toSorted(originalFirst)
        .map((track) => new Option(labelOf(track), track.id, false, track.id === list.currentId));
      select.replaceChildren(...options);
      choice.textContent = audio && `Remembered: ${nameOf(audio)}`;
    },
  };
}
