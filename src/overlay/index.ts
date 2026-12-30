import type { SubtitleStyle } from '../shared/prefs';

export type Box = { left: number; top: number; width: number; height: number };

const BADGE_MS = 900;

const STYLE = `
  :host { all: initial !important; display: none !important; }
  :host(:popover-open) {
    display: block !important;
    position: fixed !important;
    inset: 0 !important;
    pointer-events: none !important;
  }
  .badge {
    position: absolute;
    padding: 4px 8px;
    border-radius: 8px;
    background: #111;
    color: #fff;
    font: 600 14px/1.3 system-ui, sans-serif;
    font-variant-numeric: tabular-nums;
  }
  .picture {
    position: absolute;
    display: flex;
    align-items: var(--subtitles-side, end);
    justify-content: center;
    container-type: size;
  }
  .subtitles {
    max-width: 90%;
    margin: 6cqh 0 max(8cqh, var(--subtitles-bottom, 56px));
    padding: 0.1em 0.4em;
    border-radius: 0.2em;
    color: #fff;
    font: 600 12px/1.25 system-ui, sans-serif;
    text-align: center;
    text-shadow: 0 0 2px #000, 0 1px 3px #000;
    white-space: pre-wrap;
  }
  .subtitles[data-size='small'] { font-size: max(11px, 3.5cqh); }
  .subtitles[data-size='medium'] { font-size: max(12px, 5cqh); }
  .subtitles[data-size='large'] { font-size: max(14px, 7cqh); }
  .subtitles[data-background='true'] { background: rgb(0 0 0 / 0.72); text-shadow: none; }
  .badge:empty, .subtitles:empty { display: none; }
`;

type Overlay = { host: HTMLElement; badge: HTMLElement; picture: HTMLElement; subtitles: HTMLElement };

function createOverlay(): Overlay {
  const host = document.createElement('div');
  host.popover = 'manual';
  const style = new CSSStyleSheet();
  style.replaceSync(STYLE);
  const badge = document.createElement('div');
  badge.className = 'badge';
  const subtitles = document.createElement('div');
  subtitles.className = 'subtitles';
  const picture = document.createElement('div');
  picture.className = 'picture';
  picture.append(subtitles);
  const root = host.attachShadow({ mode: 'closed' });
  root.adoptedStyleSheets = [style];
  root.append(picture, badge);
  document.addEventListener('fullscreenchange', () => {
    if (host.matches(':popover-open')) bringToTop(host);
  });
  return { host, badge, picture, subtitles };
}

function bringToTop(host: HTMLElement): void {
  if (!host.isConnected) document.documentElement.append(host);
  if (host.matches(':popover-open')) host.hidePopover();
  host.showPopover();
}

let overlay: Overlay | undefined;
let hiding: ReturnType<typeof setTimeout> | undefined;

const empty = ({ host, badge, subtitles }: Overlay, part: HTMLElement): void => {
  part.textContent = '';
  if (!badge.textContent && !subtitles.textContent && host.matches(':popover-open')) host.hidePopover();
};

export function showBadge(media: HTMLMediaElement, text: string): void {
  const current = (overlay ??= createOverlay());
  const box = media.getBoundingClientRect();
  current.badge.style.left = `${Math.max(0, box.left) + 12}px`;
  current.badge.style.top = `${Math.max(0, box.top) + 12}px`;
  current.badge.textContent = text;
  bringToTop(current.host);
  clearTimeout(hiding);
  hiding = setTimeout(() => empty(current, current.badge), BADGE_MS);
}

export function showSubtitles({ left, top, width, height }: Box, text: string, style: SubtitleStyle): void {
  const { host, picture, subtitles } = (overlay ??= createOverlay());
  Object.assign(picture.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
  subtitles.dataset.size = style.size;
  subtitles.dataset.background = String(style.background);
  if (subtitles.textContent !== text) subtitles.textContent = text;
  if (!host.matches(':popover-open')) bringToTop(host);
}

export function hideSubtitles(): void {
  if (overlay?.subtitles.textContent) empty(overlay, overlay.subtitles);
}
