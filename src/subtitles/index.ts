import { hideSubtitles, showSubtitles, type Box } from '../overlay';
import { listen } from '../shared/natives';
import type { Outcome } from '../shared/outcome';
import type { PrefsStore } from '../shared/prefs';
import type { Snapshot } from '../shared/protocol';
import { playerOf } from '../video';
import { formatOffset } from './format';
import { parseSrt, type Cue } from './parse-srt';

export { readSubtitleFile } from './read-file';

type Loaded = { video: HTMLVideoElement; name: string; cues: Cue[]; offset: number };

type Subtitles = {
  attach(media: HTMLMediaElement): void;
  load(media: HTMLMediaElement, name: string, text: string): Outcome;
  shift(media: HTMLMediaElement, seconds: number): Outcome;
  clear(media: HTMLMediaElement): void;
  read(media: HTMLMediaElement): Snapshot['subtitles'];
};

const visibleBox = (video: HTMLVideoElement): Box => {
  const picture = video.getBoundingClientRect();
  const player = playerOf(video).getBoundingClientRect();
  const left = Math.max(picture.left, player.left);
  const top = Math.max(picture.top, player.top);
  return {
    left,
    top,
    width: Math.min(picture.right, player.right) - left,
    height: Math.min(picture.bottom, player.bottom) - top,
  };
};

export function createSubtitles(prefs: PrefsStore): Subtitles {
  let loaded: Loaded | null = null;
  let frame = 0;

  const loadedOn = (media: HTMLMediaElement): Loaded | null => (loaded?.video === media ? loaded : null);

  const clear = (media: HTMLMediaElement): void => {
    if (!loadedOn(media)) return;
    loaded = null;
    cancelAnimationFrame(frame);
    hideSubtitles();
  };

  const draw = ({ video, cues, offset }: Loaded): void => {
    const { enabled, subtitleStyle } = prefs.current();
    const time = video.currentTime - offset;
    const current = enabled ? cues.filter(({ start, end }) => start <= time && time < end) : [];
    if (current.length === 0) hideSubtitles();
    else showSubtitles(visibleBox(video), current.flatMap(({ lines }) => lines).join('\n'), subtitleStyle);
  };

  const keepDrawing = (): void => {
    if (!loaded) return;
    if (!loaded.video.isConnected) return clear(loaded.video);
    draw(loaded);
    frame = requestAnimationFrame(keepDrawing);
  };

  return {
    attach: (media) => listen(media, 'emptied', () => clear(media)),
    load(media, name, text) {
      if (!(media instanceof HTMLVideoElement)) return null;
      const cues = parseSrt(text);
      if (cues.length === 0) return { error: 'This file has no subtitles that can be read.' };
      cancelAnimationFrame(frame);
      loaded = { video: media, name, cues, offset: 0 };
      keepDrawing();
      return { badge: name };
    },
    shift(media, seconds) {
      const current = loadedOn(media);
      if (!current) return null;
      current.offset = Math.round((current.offset + seconds) * 10) / 10;
      return { badge: formatOffset(current.offset) };
    },
    clear,
    read(media) {
      const current = loadedOn(media);
      return current && { name: current.name, offset: current.offset };
    },
  };
}
