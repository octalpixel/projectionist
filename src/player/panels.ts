import type { Icon } from './elements';

export type Panel = { name: string; icon: Icon | null; element: HTMLElement; refresh(): void };

export type Panels = {
  isOpen(): boolean;
  toggle(panel: Panel): void;
  close(): void;
  changed(listener: () => void): void;
};

export function createPanels(all: Panel[]): Panels {
  const listeners: (() => void)[] = [];
  const show = (open: Panel | null): void => {
    for (const panel of all) panel.element.hidden = panel !== open;
    open?.refresh();
    for (const listener of listeners) listener();
  };
  show(null);
  return {
    isOpen: () => all.some(({ element }) => !element.hidden),
    toggle: (panel) => show(panel.element.hidden ? panel : null),
    close: () => show(null),
    changed: (listener) => void listeners.push(listener),
  };
}
