import { button } from '../popup/elements';

const ICONS = {
  play: '<path class="solid" d="M7.5 5v14l11-7z"/>',
  pause: '<path class="solid" d="M7 5h3v14H7zM14 5h3v14h-3z"/>',
  back: '<path d="M4 12.5a8 8 0 1 0 3-6.2M7.5 2.8l-.9 3.8 3.9.8"/><text x="12" y="15.4">10</text>',
  forward: '<path d="M20 12.5a8 8 0 1 1-3-6.2M16.5 2.8l.9 3.8-3.9.8"/><text x="12" y="15.4">10</text>',
  loud: '<path class="solid" d="M4 9.5h3.5l4.5-4v13l-4.5-4H4z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>',
  muted: '<path class="solid" d="M4 9.5h3.5l4.5-4v13l-4.5-4H4z"/><path d="m16 9.5 5 5M21 9.5l-5 5"/>',
  next: '<path class="solid" d="M6 5.5v13l9.5-6.5z"/><path d="M18.5 5.5v13"/>',
  queue: '<path d="M4 6.5h16M4 12h16M4 17.5h9"/>',
  tracks:
    '<path d="M4.5 5h15A1.5 1.5 0 0 1 21 6.5v9a1.5 1.5 0 0 1-1.5 1.5H13l-4 3.5V17H4.5A1.5 1.5 0 0 1 3 15.5v-9A1.5 1.5 0 0 1 4.5 5zM7 9.5h10M7 13h6"/>',
  fullscreen: '<path d="M4 9V4.5h5M15 4.5h5V9M20 15v4.5h-5M9 19.5H4V15"/>',
  window: '<path d="M9 4.5V9H4M20 9h-5V4.5M15 19.5V15h5M4 15h5v4.5"/>',
};

export type Icon = keyof typeof ICONS;

export const create = <Name extends keyof HTMLElementTagNameMap>(
  name: Name,
  className: string,
  ...children: (HTMLElement | string)[]
): HTMLElementTagNameMap[Name] => {
  const element = document.createElement(name);
  element.className = className;
  element.append(...children);
  return element;
};

export function setIcon(element: HTMLButtonElement, icon: Icon, name: string, key = ''): void {
  if (element.dataset.icon === icon) return;
  element.dataset.icon = icon;
  element.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[icon]}</svg>`;
  element.ariaLabel = name;
  element.title = key ? `${name} (${key})` : name;
}

export function iconButton(icon: Icon, name: string, onClick: () => void, key = ''): HTMLButtonElement {
  const element = button('', onClick, name);
  setIcon(element, icon, name, key);
  return element;
}

export function range(name: string): HTMLInputElement {
  const element = create('input', '');
  element.type = 'range';
  element.ariaLabel = name;
  return element;
}

export function fill(element: HTMLInputElement, value: number, max: number): void {
  element.max = String(max);
  element.valueAsNumber = value;
  element.style.setProperty('--filled', `${max > 0 ? (value / max) * 100 : 0}%`);
}

export function picker(accept: string, onFiles: (files: File[]) => void): HTMLInputElement {
  const input = create('input', '');
  input.type = 'file';
  input.multiple = true;
  input.accept = accept;
  input.hidden = true;
  input.addEventListener('change', () => {
    onFiles([...(input.files ?? [])]);
    input.value = '';
  });
  return input;
}
