import { button, row, type Panel } from '../popup/elements';
import type { AudioChoice, PrefsPatch } from '../shared/prefs';
import type { Command, Track } from '../shared/protocol';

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
  const error = document.createElement('p');
  error.className = 'error';
  error.textContent = 'The site did not switch the audio.';
  element.append(heading, select, error, remembered);

  return {
    element,
    update({ tracks: list, trackError }, { prefs: { audio } }) {
      element.hidden = !list || list.tracks.length < 2;
      if (!list) return;
      const options = list.tracks
        .toSorted(originalFirst)
        .map((track) => new Option(labelOf(track), track.id, false, track.id === list.currentId));
      select.replaceChildren(...options);
      error.hidden = !trackError;
      remembered.hidden = audio === null;
      choice.textContent = audio && `Remembered: ${nameOf(audio)}`;
    },
  };
}
