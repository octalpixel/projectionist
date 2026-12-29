import { SPEED_LIMITS, type PrefsStore } from '../shared/prefs';
import { listen } from '../shared/natives';
import { watchGesture } from './gesture';
import { createResetLimit } from './reset-limit';

export { formatSpeed } from './format';

export type SpeedControl = {
  attach(media: HTMLMediaElement): void;
  prefsChanged(all: Iterable<HTMLMediaElement>): void;
  step(media: HTMLMediaElement, direction: -1 | 1): void;
  set(media: HTMLMediaElement, speed: number): void;
  toggleFast(media: HTMLMediaElement): void;
  reset(media: HTMLMediaElement): void;
};

const FAST = 1.8;
const NORMAL = 1;

const inLimits = (speed: number): number => Math.min(SPEED_LIMITS.max, Math.max(SPEED_LIMITS.min, speed));

const isSame = (left: number, right: number): boolean => Math.abs(left - right) < 0.001;

export function createSpeedControl(prefs: PrefsStore): SpeedControl {
  const gesture = watchGesture();
  const changed = new WeakSet<HTMLMediaElement>();
  const userActed = new WeakMap<HTMLMediaElement, () => void>();

  const write = (media: HTMLMediaElement, speed: number): void => {
    if (isSame(media.playbackRate, speed)) return;
    changed.add(media);
    media.playbackRate = speed;
  };

  const applySaved = (media: HTMLMediaElement): void => {
    const { enabled, speed } = prefs.current();
    if (enabled && speed !== null) write(media, speed);
  };

  const choose = (media: HTMLMediaElement, speed: number, saved: number | null): void => {
    userActed.get(media)?.();
    prefs.save({ speed: saved });
    write(media, speed);
  };

  return {
    attach(media) {
      const limit = createResetLimit();
      let corrections = 0;
      let movedAt = Number.NEGATIVE_INFINITY;

      const moved = (): void => {
        movedAt = performance.now();
      };
      const startOver = (): void => {
        moved();
        limit.restore();
        corrections = 0;
      };

      userActed.set(media, startOver);
      listen(media, 'loadstart', startOver);
      listen(media, 'seeking', moved);
      listen(media, 'play', moved);
      listen(media, 'play', () => applySaved(media));
      listen(media, 'loadedmetadata', () => applySaved(media));
      listen(media, 'ratechange', (event) => {
        const { enabled, speed } = prefs.current();
        if (!enabled) return;
        if (isSame(media.playbackRate, speed ?? NORMAL)) {
          if (corrections > 1) event.stopImmediatePropagation();
          return;
        }
        if (gesture.isHeld()) return;
        const isLoaded = media.readyState >= HTMLMediaElement.HAVE_METADATA;
        if (isLoaded && gesture.choseSpeed(media, event.timeStamp, movedAt)) {
          startOver();
          prefs.save({ speed: inLimits(media.playbackRate) });
          return;
        }
        if (speed === null || !limit.grant(event.timeStamp)) return;
        corrections += 1;
        if (corrections > 1) event.stopImmediatePropagation();
        write(media, speed);
      });
      applySaved(media);
    },
    prefsChanged(all) {
      const { enabled } = prefs.current();
      for (const media of all) {
        if (enabled) applySaved(media);
        else if (changed.has(media)) write(media, NORMAL);
      }
    },
    step(media, direction) {
      const from = prefs.current().speed ?? media.playbackRate;
      const speed = inLimits(Math.round((from + direction * SPEED_LIMITS.step) * 10) / 10);
      choose(media, speed, speed);
    },
    set(media, speed) {
      choose(media, speed, speed);
    },
    toggleFast(media) {
      if (isSame(media.playbackRate, FAST)) choose(media, NORMAL, null);
      else choose(media, FAST, FAST);
    },
    reset(media) {
      choose(media, NORMAL, null);
    },
  };
}
