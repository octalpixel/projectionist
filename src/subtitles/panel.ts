import { button, fold, row, text, toggle, type Panel } from '../popup/elements';
import { DEFAULT_PREFS, type PrefsPatch, type SubtitleStyle } from '../shared/prefs';
import type { Command } from '../shared/protocol';
import { formatOffset } from './format';
import { readSubtitleFile } from './read-file';

const SIZES = { Small: 'small', Medium: 'medium', Large: 'large' } as const;

export function subtitlesPanel(run: (command: Command) => void, save: (patch: PrefsPatch) => void): Panel {
  let style = DEFAULT_PREFS.subtitleStyle;
  const change = (part: Partial<SubtitleStyle>): void => save({ subtitleStyle: { ...style, ...part } });
  const shift = (label: string, seconds: number): HTMLButtonElement =>
    button(label, () => run({ type: 'subtitles.shift', seconds }));

  const file = document.createElement('input');
  file.type = 'file';
  file.accept = '.srt';
  file.hidden = true;
  file.addEventListener('change', async () => {
    const chosen = file.files?.item(0);
    if (!chosen) return;
    run({ type: 'subtitles.load', name: chosen.name, text: await readSubtitleFile(chosen) });
    file.value = '';
  });

  const select = document.createElement('select');
  select.ariaLabel = 'Subtitle track';
  select.addEventListener('change', () =>
    run(select.value === '' ? { type: 'subtitles.clear' } : { type: 'subtitles.select', id: select.value }),
  );
  const name = text('');
  name.className = 'filename';
  const offset = text('');
  offset.className = 'offset';
  offset.ariaLabel = 'Offset';
  const sizes = Object.entries(SIZES).map(([label, size]) => ({ size, element: button(label, () => change({ size })) }));
  const background = toggle('Background', (on) => change({ background: on }));
  const remove = button('Remove subtitles', () => run({ type: 'subtitles.clear' }));
  const loadedOnly = [
    row(shift('−0.5', -0.5), shift('−0.1', -0.1), offset, shift('+0.1', 0.1), shift('+0.5', 0.5)),
    row(...sizes.map(({ element }) => element)),
    row(text('Background'), background),
  ];
  const element = fold(
    'Subtitles',
    select,
    button('Load .srt file', () => file.click()),
    file,
    name,
    ...loadedOnly,
    remove,
  );

  return {
    element,
    update({ playback, subtitles: { tracks, shown } }, { prefs }) {
      element.hidden = !playback.video;
      for (const part of loadedOnly) part.hidden = shown === null;
      select.hidden = tracks.length === 0;
      name.hidden = remove.hidden = shown === null || shown.id !== null;
      style = prefs.subtitleStyle;
      background.checked = style.background;
      for (const { size, element: choice } of sizes) choice.ariaPressed = String(size === style.size);
      const fromFile = shown?.id === null;
      select.replaceChildren(
        new Option(fromFile ? 'From the file below' : 'Off', '', false, !shown || fromFile),
        ...tracks.map(({ id, label }) => new Option(label, id, false, id === shown?.id)),
      );
      if (tracks.length > 0 || shown) element.open = true;
      if (!shown) return;
      name.textContent = shown.name;
      offset.textContent = formatOffset(shown.offset);
    },
  };
}
