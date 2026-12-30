import { button } from '../popup/elements';
import '../shared/look.css';
import { droppedFiles } from './files';
import './player.css';

export type QueueItem = { file: File; problem: string };

type Actions = {
  add(files: File[]): void;
  play(item: QueueItem): void;
  move(item: QueueItem, to: number): void;
  remove(item: QueueItem): void;
  clear(): void;
  previous(): void;
  next(): void;
};

type View = { video: HTMLVideoElement; render(queue: QueueItem[], current: QueueItem | null): void };

const create = <Name extends keyof HTMLElementTagNameMap>(
  name: Name,
  className: string,
  ...children: HTMLElement[]
): HTMLElementTagNameMap[Name] => {
  const element = document.createElement(name);
  element.className = className;
  element.append(...children);
  return element;
};

function picker(label: string, onFiles: (files: File[]) => void): { input: HTMLInputElement; open: HTMLButtonElement } {
  const input = document.createElement('input');
  input.type = 'file';
  input.multiple = true;
  input.hidden = true;
  input.addEventListener('change', () => {
    onFiles([...(input.files ?? [])]);
    input.value = '';
  });
  return { input, open: button(label, () => input.click()) };
}

export function createView(actions: Actions): View {
  const video = create('video', '');
  video.controls = true;
  video.autoplay = true;
  const hint = create('p', 'hint');
  hint.textContent = 'Drop videos or a folder here';
  const toggle = button('Hide queue', () => {
    side.hidden = !side.hidden;
    toggle.textContent = side.hidden ? 'Show queue' : 'Hide queue';
    toggle.ariaLabel = toggle.textContent;
  });
  toggle.className = 'toggle';

  const files = picker('Add files', actions.add);
  files.input.accept = 'video/*,.mkv,.srt';
  const folder = picker('Add folder', actions.add);
  folder.input.webkitdirectory = true;
  const controls = create(
    'div',
    'controls',
    button('Previous', actions.previous),
    button('Next', actions.next),
    button('Clear', actions.clear),
  );
  const list = create('ol', '');
  const side = create('aside', '', create('div', 'controls', files.open, folder.open), controls, list);
  document.body.append(create('main', '', video, hint, toggle), side, files.input, folder.input);

  let dragged: QueueItem | null = null;

  const row = (item: QueueItem, index: number, isCurrent: boolean): HTMLElement => {
    const { name } = item.file;
    const play = button(name, () => actions.play(item), `Play ${name}`);
    play.className = 'name';
    const problem = create('p', 'problem');
    problem.textContent = item.problem;
    const element = create(
      'li',
      '',
      play,
      button('↑', () => actions.move(item, index - 1), `Move ${name} up`),
      button('↓', () => actions.move(item, index + 1), `Move ${name} down`),
      button('✕', () => actions.remove(item), `Remove ${name}`),
      problem,
    );
    element.draggable = true;
    element.ariaCurrent = String(isCurrent);
    element.addEventListener('dragstart', () => {
      dragged = item;
    });
    element.addEventListener('dragend', () => {
      dragged = null;
    });
    element.addEventListener('drop', () => {
      if (dragged) actions.move(dragged, index);
    });
    return element;
  };

  document.addEventListener('dragover', (event) => event.preventDefault());
  document.addEventListener('drop', async (event) => {
    event.preventDefault();
    if (event.dataTransfer) actions.add(await droppedFiles(event.dataTransfer));
  });

  return {
    video,
    render(queue, current) {
      hint.hidden = queue.length > 0;
      video.hidden = queue.length === 0;
      controls.hidden = queue.length === 0;
      list.replaceChildren(...queue.map((item, index) => row(item, index, item === current)));
      document.title = current?.file.name ?? 'Video player';
    },
  };
}
