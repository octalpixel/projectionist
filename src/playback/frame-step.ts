import type { Outcome } from '../shared/outcome';
import { isNetflix } from '../sites/netflix';
import { seekTo } from './seek';

const PAST_EDGE_S = 0.001;
const REDRAW_S = 0.0001;
const PROBE_S = 1 / 120;
const LONGEST_FRAME_S = 0.25;
const PRESENT_LIMIT_MS = 150;

const durations = new WeakMap<HTMLVideoElement, number>();
const stepping = new WeakSet<HTMLVideoElement>();

const showFrame = (video: HTMLVideoElement, time: number): Promise<number | null> =>
  new Promise((resolve) => {
    const request = video.requestVideoFrameCallback((_now, { mediaTime }) => resolve(mediaTime));
    const giveUp = (): void => {
      video.cancelVideoFrameCallback(request);
      resolve(null);
    };
    video.addEventListener('seeked', () => setTimeout(giveUp, PRESENT_LIMIT_MS), { once: true });
    if (!seekTo(video, time)) giveUp();
  });

const visibleFrame = async (video: HTMLVideoElement): Promise<number> => {
  try {
    const frame = new VideoFrame(video);
    frame.close();
    return frame.timestamp / 1_000_000;
  } catch (error) {
    if (!(error instanceof DOMException)) throw error;
    return (await showFrame(video, video.currentTime + REDRAW_S)) ?? video.currentTime;
  }
};

const moveOneFrame = async (video: HTMLVideoElement, direction: -1 | 1): Promise<void> => {
  const from = await visibleFrame(video);
  const first = direction === 1 ? (durations.get(video) ?? PROBE_S) : 0;
  for (let distance = first; distance < LONGEST_FRAME_S; distance += PROBE_S) {
    const target = from + direction * (distance + PAST_EDGE_S);
    if (target < 0 || target > video.duration) return;
    const frame = await showFrame(video, target);
    if (frame === null || (frame - from) * direction < PAST_EDGE_S) continue;
    durations.set(video, Math.abs(frame - from));
    return;
  }
};

export async function stepFrame(media: HTMLMediaElement, direction: -1 | 1): Promise<Outcome> {
  if (!(media instanceof HTMLVideoElement) || stepping.has(media)) return null;
  if (isNetflix()) return { error: 'Frame step is not available on Netflix.' };
  if (media.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return null;
  media.pause();
  stepping.add(media);
  await moveOneFrame(media, direction).finally(() => stepping.delete(media));
  return null;
}
