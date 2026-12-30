import type { Outcome } from '../shared/outcome';
import { listen } from '../shared/natives';
import type { Loop } from '../shared/protocol';
import { loopLabel } from './format';
import { seekTo } from './seek';

const SHORTEST_S = 0.1;
const TOLERANCE_S = 0.5;

type Loops = {
  attach(media: HTMLMediaElement): void;
  read(media: HTMLMediaElement): Loop | null;
  mark(media: HTMLMediaElement): Outcome;
};

const nextLoop = (loop: Loop | undefined, time: number): Loop | null => {
  if (!loop) return { start: time, end: null };
  if (loop.end !== null) return null;
  if (Math.abs(time - loop.start) < SHORTEST_S) return loop;
  return { start: Math.min(loop.start, time), end: Math.max(loop.start, time) };
};

export function createLoops(isEnabled: () => boolean): Loops {
  const loops = new WeakMap<HTMLMediaElement, Loop>();

  const repeat = (media: HTMLMediaElement): void => {
    const loop = loops.get(media);
    if (!loop || loop.end === null || !isEnabled() || media.paused || media.seeking) return;
    if (media.currentTime >= loop.end) seekTo(media, loop.start);
  };

  const watchFrames = (video: HTMLVideoElement, loop: Loop): void => {
    video.requestVideoFrameCallback(() => {
      if (loops.get(video) !== loop) return;
      repeat(video);
      watchFrames(video, loop);
    });
  };

  return {
    attach(media) {
      listen(media, 'emptied', () => loops.delete(media));
      listen(media, 'timeupdate', () => repeat(media));
      listen(media, 'seeking', () => {
        const loop = loops.get(media);
        if (!loop || loop.end === null) return;
        const { currentTime } = media;
        if (currentTime < loop.start - TOLERANCE_S || currentTime > loop.end + TOLERANCE_S) loops.delete(media);
      });
    },
    read: (media) => loops.get(media) ?? null,
    mark(media) {
      const loop = nextLoop(loops.get(media), media.currentTime);
      if (loop) loops.set(media, loop);
      else loops.delete(media);
      if (loop && loop.end !== null && media instanceof HTMLVideoElement) watchFrames(media, loop);
      return { badge: loop ? loopLabel(loop) : 'Loop off' };
    },
  };
}
