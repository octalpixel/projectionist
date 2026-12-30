import { create } from './elements';

const KEYS = [
  ['Space', 'Play or pause'],
  ['←  →', '10 seconds'],
  ['F', 'Fullscreen'],
  ['N', 'Next video'],
];

export function startScreen(addButtons: HTMLElement[]): HTMLElement {
  const waiting = create('span', 'waiting', 'Drop videos or a folder here');
  const dropping = create('span', 'dropping', 'Drop to play');
  return create(
    'div',
    'start',
    create('div', 'beam'),
    create('div', 'lens'),
    create(
      'div',
      'invitation',
      create('h1', '', waiting, dropping),
      create('p', '', 'MKV, MP4, WebM and MOV, with .srt subtitles. Your files stay on this computer.'),
      create('div', 'add', ...addButtons),
    ),
    create(
      'dl',
      'keys',
      ...KEYS.map(([key = '', action = '']) => create('div', '', create('dt', '', key), create('dd', '', action))),
    ),
  );
}
