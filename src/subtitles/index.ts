import { hideSubtitles, showSubtitles, type Box } from '../overlay';
import { listen } from '../shared/natives';
import type { Outcome } from '../shared/outcome';
import type { PrefsStore } from '../shared/prefs';
import type { Snapshot } from '../shared/protocol';
import { playerOf } from '../video';
import { formatOffset } from './format';
import type { Cue } from './cue';
import { parseSrt } from './parse-srt';
import { chosenTrack, trackOf, tracksOf } from './tracks';

export { formatOffset } from './format';
export { subtitlesInside } from './matroska';
export { readSubtitleFile } from './read-file';
export { publishSubtitles, type SubtitleTrack } from './tracks';

type Loaded = { video: HTMLVideoElement; id: string | null; name: string; cues: Cue[]; offset: number };

type Subtitles = {
  attach(media: HTMLMediaElement): void;
  load(media: HTMLMediaElement, name: string, text: string): Outcome;
  shift(media: HTMLMediaElement, seconds: number): Outcome;
  select(media: HTMLMediaElement, id: string): Outcome;
  remove(media: HTMLMediaElement): void;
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

  const show = (video: HTMLVideoElement, id: string | null, name: string, cues: Cue[]): Outcome => {
    cancelAnimationFrame(frame);
    loaded = { video, id, name, cues, offset: 0 };
    keepDrawing();
    return { badge: name };
  };

  const showTrack = (video: HTMLVideoElement, id: string): Outcome => {
    const track = trackOf(video, id);
    if (!track) return null;
    const cues: Cue[] = [];
    const read = async (): Promise<void> => {
      for await (const cue of track.cues()) {
        if (loaded?.cues !== cues) return;
        cues.push(cue);
      }
    };
    const outcome = show(video, id, track.label, cues);
    void read();
    return outcome;
  };

  const applySaved = (media: HTMLMediaElement): void => {
    const { enabled, subtitles } = prefs.current();
    if (!enabled || !subtitles || !(media instanceof HTMLVideoElement) || loadedOn(media)) return;
    const id = chosenTrack(media, subtitles);
    if (id !== null) showTrack(media, id);
  };

  return {
    attach(media) {
      listen(media, 'emptied', () => clear(media));
      listen(media, 'playing', () => applySaved(media));
    },
    load(media, name, text) {
      if (!(media instanceof HTMLVideoElement)) return null;
      const cues = parseSrt(text);
      if (cues.length === 0) return { error: 'This file has no subtitles that can be read.' };
      return show(media, null, name, cues);
    },
    select(media, id) {
      const track = trackOf(media, id);
      if (!track || !(media instanceof HTMLVideoElement)) return null;
      prefs.save({ subtitles: { language: track.language, name: track.label } });
      return showTrack(media, id);
    },
    shift(media, seconds) {
      const current = loadedOn(media);
      if (!current) return null;
      current.offset = Math.round((current.offset + seconds) * 10) / 10;
      return { badge: formatOffset(current.offset) };
    },
    remove(media) {
      clear(media);
      if (prefs.current().subtitles) prefs.save({ subtitles: null });
    },
    read(media) {
      const current = loadedOn(media);
      const shown = current && { id: current.id, name: current.name, offset: current.offset };
      return { tracks: tracksOf(media), shown };
    },
  };
}
