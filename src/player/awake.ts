import type { Panels } from './panels';

const IDLE_MS = 2500;

export function hideWhenIdle(video: HTMLVideoElement, bar: HTMLElement, panels: Panels): void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const show = (): void => {
    document.documentElement.dataset.controls = panels.isOpen() ? 'panel' : 'shown';
    clearTimeout(timer);
    timer = setTimeout(hide, IDLE_MS);
  };
  const hide = (): void => {
    if (video.paused || panels.isOpen() || bar.matches(':hover, :has(:focus-visible)')) return show();
    document.documentElement.dataset.controls = 'hidden';
  };
  for (const type of ['pointermove', 'pointerdown', 'keydown', 'focusin']) document.addEventListener(type, show);
  for (const type of ['play', 'pause']) video.addEventListener(type, show);
  panels.changed(show);
  show();
}
