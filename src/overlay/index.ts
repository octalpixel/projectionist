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
`;

type Overlay = { host: HTMLElement; badge: HTMLElement };

function createOverlay(): Overlay {
  const host = document.createElement('div');
  host.popover = 'manual';
  const style = new CSSStyleSheet();
  style.replaceSync(STYLE);
  const badge = document.createElement('div');
  badge.className = 'badge';
  const root = host.attachShadow({ mode: 'closed' });
  root.adoptedStyleSheets = [style];
  root.append(badge);
  document.addEventListener('fullscreenchange', () => {
    if (host.matches(':popover-open')) bringToTop(host);
  });
  return { host, badge };
}

function bringToTop(host: HTMLElement): void {
  if (!host.isConnected) document.documentElement.append(host);
  if (host.matches(':popover-open')) host.hidePopover();
  host.showPopover();
}

let overlay: Overlay | undefined;
let hiding: ReturnType<typeof setTimeout> | undefined;

export function showBadge(media: HTMLMediaElement, text: string): void {
  const { host, badge } = (overlay ??= createOverlay());
  const box = media.getBoundingClientRect();
  badge.style.left = `${Math.max(0, box.left) + 12}px`;
  badge.style.top = `${Math.max(0, box.top) + 12}px`;
  badge.textContent = text;
  bringToTop(host);
  clearTimeout(hiding);
  hiding = setTimeout(() => host.hidePopover(), BADGE_MS);
}
