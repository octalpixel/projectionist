import { listen } from '../shared/natives';

const CHOICE_MS = 500;

export type Gesture = {
  isHeld(): boolean;
  choseSpeed(media: HTMLMediaElement, at: number, mediaMovedAt: number): boolean;
};

export function watchGesture(): Gesture {
  let held = false;
  let endedAt = Number.NEGATIVE_INFINITY;
  let endedOn: EventTarget | null = null;

  const start = (event: UIEvent): void => {
    if (event.isTrusted) held = true;
  };
  const release = (): void => {
    held = false;
  };
  const end = (event: UIEvent): void => {
    if (!event.isTrusted) return;
    release();
    endedAt = event.timeStamp;
    endedOn = event.target;
  };

  listen(window, 'pointerdown', start);
  listen(window, 'pointerup', end);
  listen(window, 'click', end);
  listen(window, 'pointercancel', release);
  listen(window, 'keydown', (event) => {
    if (!event.metaKey && !event.ctrlKey && !event.altKey) start(event);
  });
  listen(window, 'keyup', end);
  listen(window, 'blur', (event) => {
    if (event.target === window) release();
  });

  return {
    isHeld: () => held,
    choseSpeed: (media, at, mediaMovedAt) =>
      endedOn !== media && mediaMovedAt < endedAt && at - endedAt < CHOICE_MS,
  };
}
