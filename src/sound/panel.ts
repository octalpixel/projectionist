import { button, row, slider, type Panel } from '../popup/elements';
import { BOOST_LIMITS, type PrefsPatch } from '../shared/prefs';
import type { SoundRoute } from '../shared/protocol';

const NOTES: Record<SoundRoute, string> = {
  page: '',
  waiting: 'Click the page once to start the boost.',
  tab: 'This site blocks boost inside the page.',
  silent: 'Reload the page to get its sound back.',
};

type Actions = { save(patch: PrefsPatch): void; capture(): void; release(): void };

export function soundPanel({ save, capture, release }: Actions): Panel {
  const element = document.createElement('section');
  const heading = document.createElement('h2');
  heading.textContent = 'Volume';
  const readout = document.createElement('output');
  readout.ariaLabel = 'Current boost';
  const range = slider('Boost', BOOST_LIMITS, (boost) => save({ boost }));
  const voiceLabel = document.createElement('span');
  voiceLabel.textContent = 'Voice boost';
  const voice = document.createElement('input');
  voice.type = 'checkbox';
  voice.role = 'switch';
  voice.ariaLabel = 'Voice boost';
  voice.addEventListener('change', () => save({ voice: voice.checked }));
  const note = document.createElement('p');
  note.className = 'note';
  const captureButton = button('Boost the whole tab', capture);
  const releaseButton = button('Stop tab boost', release);
  element.append(heading, row(readout), range.element, row(voiceLabel, voice), note, captureButton, releaseButton);

  return {
    element,
    update({ soundRoute }, { prefs, captured }) {
      readout.textContent = `${Math.round(prefs.boost * 100)}%`;
      range.show(prefs.boost);
      voice.checked = prefs.voice;
      note.textContent = captured ? '' : NOTES[soundRoute];
      note.hidden = note.textContent === '';
      captureButton.hidden = captured || soundRoute !== 'tab';
      releaseButton.hidden = !captured;
    },
  };
}
