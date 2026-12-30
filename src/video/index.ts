import { listen } from '../shared/natives';
import { watchShadowRoots } from './shadow-roots';

export { playerOf } from './player';
export { focusedElement } from './shadow-roots';

type MediaTracker = {
  active(): HTMLMediaElement | null;
  all(): Iterable<HTMLMediaElement>;
};

const isPlaying = (media: HTMLMediaElement): boolean => !media.paused && !media.ended;

const isAlive = (media: HTMLMediaElement): boolean => media.isConnected || isPlaying(media);

const isDecorative = (media: HTMLMediaElement): boolean =>
  media instanceof HTMLVideoElement && media.muted && media.loop && !media.controls;

const isControllable = (media: HTMLMediaElement): boolean =>
  !(media.srcObject instanceof MediaStream) && !isDecorative(media);

const covers = (media: HTMLMediaElement, { clientX, clientY }: PointerEvent): boolean => {
  const box = media.getBoundingClientRect();
  return clientX >= box.left && clientX <= box.right && clientY >= box.top && clientY <= box.bottom;
};

export function trackMedia(events: {
  found(media: HTMLMediaElement): void;
  activeChanged(media: HTMLMediaElement | null): void;
}): MediaTracker {
  const found = new WeakSet<HTMLMediaElement>();
  const known = new Set<HTMLMediaElement>();
  let current: HTMLMediaElement | null = null;

  const activate = (media: HTMLMediaElement | null): void => {
    if (current === media) return;
    current = media;
    events.activeChanged(media);
  };

  const refresh = (): void => {
    for (const media of known) if (!isAlive(media)) known.delete(media);
    if (!current || (known.has(current) && isControllable(current))) return;
    activate([...known].find((media) => isPlaying(media) && isControllable(media)) ?? null);
  };

  const discover = (media: HTMLMediaElement): void => {
    if (!isControllable(media)) return;
    known.add(media);
    if (found.has(media)) return;
    found.add(media);
    listen(media, 'emptied', refresh);
    listen(media, 'pause', refresh);
    events.found(media);
  };

  const played = (media: HTMLMediaElement): void => {
    discover(media);
    if (!isControllable(media)) return;
    const interrupts = media.muted && current !== null && current !== media && isPlaying(current);
    if (!interrupts) activate(media);
  };

  const watch = (root: Document | ShadowRoot): void => {
    const discoverTarget = ({ target }: Event): void => {
      if (target instanceof HTMLMediaElement) discover(target);
    };
    listen(root, 'loadstart', discoverTarget);
    listen(root, 'loadedmetadata', discoverTarget);
    listen(root, 'play', ({ target }) => {
      if (target instanceof HTMLMediaElement) played(target);
    });
    listen(root, 'volumechange', ({ target }) => {
      if (target instanceof HTMLMediaElement && !known.has(target) && isPlaying(target)) played(target);
    });
  };

  const watchDeclaredRoots = (parent: Document | ShadowRoot): void => {
    for (const { shadowRoot } of parent.querySelectorAll('*')) {
      if (!shadowRoot || watched.has(shadowRoot)) continue;
      watchRoot(shadowRoot);
      for (const media of shadowRoot.querySelectorAll<HTMLMediaElement>('video, audio')) discover(media);
      watchDeclaredRoots(shadowRoot);
    }
  };

  const watched = new WeakSet<ShadowRoot>();
  const watchRoot = (root: ShadowRoot): void => {
    watched.add(root);
    watch(root);
  };

  watch(document);
  watchShadowRoots(watchRoot);
  document.addEventListener('DOMContentLoaded', () => watchDeclaredRoots(document));
  listen(window, 'pointerdown', (event) => {
    const pressed = [...known].find((media) => isControllable(media) && covers(media, event));
    if (pressed) activate(pressed);
  });
  HTMLMediaElement.prototype.play = new Proxy(HTMLMediaElement.prototype.play, {
    apply(play, media: HTMLMediaElement, args: []) {
      const playing = Reflect.apply(play, media, args);
      played(media);
      return playing;
    },
  });

  return {
    active() {
      refresh();
      return current;
    },
    all: () => known,
  };
}
