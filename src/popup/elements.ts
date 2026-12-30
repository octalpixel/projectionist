import type { Snapshot, TabView } from '../shared/protocol';

export type Panel = { element: HTMLElement; update(snapshot: Snapshot, view: TabView): void };

export function button(label: string, onClick: () => void, name = label): HTMLButtonElement {
  const element = document.createElement('button');
  element.type = 'button';
  element.textContent = label;
  element.ariaLabel = name;
  element.addEventListener('click', onClick);
  return element;
}

export function row(...children: HTMLElement[]): HTMLElement {
  const element = document.createElement('div');
  element.className = 'row';
  element.append(...children);
  return element;
}

export function text(content: string): HTMLElement {
  const element = document.createElement('span');
  element.textContent = content;
  return element;
}

export function section(title: string, ...children: HTMLElement[]): HTMLElement {
  const element = document.createElement('section');
  const heading = document.createElement('h2');
  heading.textContent = title;
  element.append(heading, ...children);
  return element;
}

export function fold(title: string, ...children: HTMLElement[]): HTMLDetailsElement {
  const element = document.createElement('details');
  const summary = document.createElement('summary');
  summary.textContent = title;
  const content = document.createElement('div');
  content.append(...children);
  element.append(summary, content);
  return element;
}

export function toggle(name: string, onChange: (on: boolean) => void): HTMLInputElement {
  const element = document.createElement('input');
  element.type = 'checkbox';
  element.role = 'switch';
  element.ariaLabel = name;
  element.addEventListener('change', () => onChange(element.checked));
  return element;
}

export type Slider = { element: HTMLInputElement; show(value: number): void };

export function slider(
  name: string,
  range: { min: number; max: number; step: number },
  onInput: (value: number) => void,
): Slider {
  const element = document.createElement('input');
  element.type = 'range';
  element.ariaLabel = name;
  element.min = String(range.min);
  element.max = String(range.max);
  element.step = String(range.step);
  element.addEventListener('input', () => onInput(element.valueAsNumber));
  return {
    element,
    show(value) {
      if (!element.matches(':active')) element.valueAsNumber = value;
    },
  };
}
