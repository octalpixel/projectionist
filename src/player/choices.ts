import { button } from '../popup/elements';
import { create } from './elements';

type Choice = { id: string; label: string };

export function choices(title: string, onChoose: (id: string) => void) {
  const list = create('div', 'choices');
  const element = create('section', '', create('h2', '', title), list);
  let shown = '';
  return {
    element,
    show(items: Choice[], currentId: string): void {
      const key = JSON.stringify(items);
      if (key !== shown) list.replaceChildren(...items.map(({ id, label }) => button(label, () => onChoose(id))));
      shown = key;
      for (const [index, item] of [...list.children].entries()) item.ariaPressed = String(items[index]?.id === currentId);
    },
  };
}
