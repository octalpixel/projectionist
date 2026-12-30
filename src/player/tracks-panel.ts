import { button, row } from '../popup/elements';
import type { SubtitleStyle, PrefsStore } from '../shared/prefs';
import type { Command, Snapshot } from '../shared/protocol';
import { formatOffset, readSubtitleFile } from '../subtitles';
import { choices } from './choices';
import { create, picker } from './elements';
import type { Panel } from './panels';

const OFF = 'off';
const FROM_FILE = 'file';
const SIZES: { id: SubtitleStyle['size']; label: string }[] = [
  { id: 'small', label: 'Small' },
  { id: 'medium', label: 'Medium' },
  { id: 'large', label: 'Large' },
];

export function tracksPanel(run: (command: Command | null) => Promise<Snapshot | null>, prefs: PrefsStore): Panel {
  const send = async (command: Command | null): Promise<void> => {
    const snapshot = await run(command);
    if (snapshot) show(snapshot);
  };
  const shift = (label: string, seconds: number): HTMLButtonElement =>
    button(label, () => void send({ type: 'subtitles.shift', seconds }));

  const audio = choices('Audio', (id) => void send({ type: 'track.select', id }));
  const subtitles = choices('Subtitles', (id) => {
    if (id !== FROM_FILE) void send(id === OFF ? { type: 'subtitles.clear' } : { type: 'subtitles.select', id });
  });
  const size = choices('Size', (id) => {
    const chosen = SIZES.find((option) => option.id === id);
    if (chosen) prefs.save({ subtitleStyle: { ...prefs.current().subtitleStyle, size: chosen.id } });
    void send(null);
  });
  const offset = create('span', 'offset');
  offset.ariaLabel = 'Offset';
  const timing = create(
    'section',
    '',
    create('h2', '', 'Timing'),
    row(shift('−0.5', -0.5), shift('−0.1', -0.1), offset, shift('+0.1', 0.1), shift('+0.5', 0.5)),
  );
  const adjust = create('div', 'columns adjust', size.element, timing);
  const file = picker('.srt', async ([chosen]) => {
    if (chosen) await send({ type: 'subtitles.load', name: chosen.name, text: await readSubtitleFile(chosen) });
  });
  const load = button('Load .srt file', () => file.click());

  function show({ tracks, subtitles: { tracks: inside, shown } }: Snapshot): void {
    const list = tracks === 'hidden-by-chrome' ? null : tracks;
    audio.element.hidden = list === null;
    if (list) audio.show(list.tracks, list.currentId);
    const loaded = shown && shown.id === null ? [{ id: FROM_FILE, label: shown.name }] : [];
    subtitles.show([{ id: OFF, label: 'Off' }, ...inside, ...loaded], shown ? (shown.id ?? FROM_FILE) : OFF);
    adjust.hidden = shown === null;
    size.show(SIZES, prefs.current().subtitleStyle.size);
    offset.textContent = formatOffset(shown?.offset ?? 0);
  }

  return {
    name: 'Audio and subtitles',
    icon: 'tracks',
    element: create(
      'div',
      'panel tracks',
      create('div', 'columns', audio.element, subtitles.element),
      adjust,
      create('footer', '', load, file),
    ),
    refresh: () => void send(null),
  };
}
