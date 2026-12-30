import { button } from '../popup/elements';
import { create } from './elements';
import type { Panel } from './panels';
import { watchedPart } from './positions';

export type QueueItem = { file: File; problem: string };

export type QueueActions = {
  play(item: QueueItem): void;
  move(item: QueueItem, to: number): void;
  remove(item: QueueItem): void;
  clear(): void;
};

type QueuePanel = Panel & { render(queue: QueueItem[], current: QueueItem | null): void };

export function queuePanel(actions: QueueActions, addButtons: HTMLElement[]): QueuePanel {
  const list = create('ol', '');
  let dragged: QueueItem | null = null;
  let shown: { item: QueueItem; watched: HTMLElement }[] = [];

  const rowOf = (item: QueueItem, index: number, isCurrent: boolean, watched: HTMLElement): HTMLElement => {
    const { name } = item.file;
    const play = button(name, () => actions.play(item), `Play ${name}`);
    play.className = 'name';
    const edit = create(
      'span',
      'edit',
      button('↑', () => actions.move(item, index - 1), `Move ${name} up`),
      button('↓', () => actions.move(item, index + 1), `Move ${name} down`),
      button('✕', () => actions.remove(item), `Remove ${name}`),
    );
    const element = create('li', '', play, edit, create('p', 'problem', item.problem), watched);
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

  const refresh = (): void => {
    for (const { item, watched } of shown) watched.style.setProperty('--filled', `${watchedPart(item.file) * 100}%`);
  };

  return {
    name: 'Queue',
    icon: 'queue',
    element: create(
      'div',
      'panel queue',
      create('h2', '', 'Queue'),
      list,
      create('footer', '', ...addButtons, button('Clear', actions.clear)),
    ),
    refresh,
    render(queue, current) {
      shown = queue.map((item) => ({ item, watched: create('div', 'watched') }));
      list.replaceChildren(...shown.map(({ item, watched }, index) => rowOf(item, index, item === current, watched)));
      refresh();
    },
  };
}
