import * as v from 'valibot';
import type { Track } from '../shared/protocol';
import type { TrackAdapter } from './adapter';

const PLAYER = '#movie_player, #shorts-player';
const SWITCH_LIMIT_MS = 3500;
const SWITCH_CHECK_MS = 100;

const TextSchema = v.pipe(v.string(), v.minLength(1));
const IdSchema = v.object({ id: TextSchema });
const VideoDataSchema = v.object({ video_id: TextSchema });
const LanguageInfoSchema = v.object({
  id: v.pipe(v.string(), v.regex(/^.+\.\d+$/)),
  name: TextSchema,
  isDefault: v.boolean(),
  isAutoDubbed: v.boolean(),
});

type Player = { player: Element; tracks: unknown[]; currentId: string };

const call = (target: unknown, method: string, ...args: unknown[]): unknown => {
  if (typeof target !== 'object' || target === null) return undefined;
  const found: unknown = Reflect.get(target, method);
  if (typeof found !== 'function') return undefined;
  try {
    return Reflect.apply(found, target, args);
  } catch {
    return undefined;
  }
};

const idOf = (track: unknown): string | null => {
  const parsed = v.safeParse(IdSchema, track);
  return parsed.success ? parsed.output.id : null;
};

const kindOf = (type: string, isDefault: boolean, isAutoDubbed: boolean): Track['kind'] => {
  if (isAutoDubbed) return 'auto-dub';
  if (type === '4') return 'original';
  if (type === '3') return 'dub';
  return isDefault ? 'original' : 'unknown';
};

const readTrack = (track: unknown): Track | null => {
  const id = idOf(track);
  const info = v.safeParse(LanguageInfoSchema, call(track, 'getLanguageInfo'));
  if (id === null || !info.success) return null;
  const { name, isDefault, isAutoDubbed } = info.output;
  const split = info.output.id.lastIndexOf('.');
  return {
    id,
    language: info.output.id.slice(0, split),
    label: name,
    kind: kindOf(info.output.id.slice(split + 1), isDefault, isAutoDubbed),
  };
};

const readyPlayer = (media: HTMLMediaElement): Player | null => {
  const player = media.closest(PLAYER);
  if (!player || player.classList.contains('ad-showing')) return null;
  const tracks = call(player, 'getAvailableAudioTracks');
  const currentId = idOf(call(player, 'getAudioTrack'));
  if (!Array.isArray(tracks) || tracks.length < 2) return null;
  if (currentId === null || !tracks.some((track) => idOf(track) === currentId)) return null;
  return { player, tracks, currentId };
};

const becameCurrent = async (player: Element, id: string): Promise<boolean> => {
  const deadline = performance.now() + SWITCH_LIMIT_MS;
  while (idOf(call(player, 'getAudioTrack')) !== id) {
    if (performance.now() > deadline) return false;
    await new Promise((resolve) => setTimeout(resolve, SWITCH_CHECK_MS));
  }
  return true;
};

export const youtubeTracks: TrackAdapter = {
  videoKey(media) {
    const data = v.safeParse(VideoDataSchema, call(media.closest(PLAYER), 'getVideoData'));
    return data.success ? data.output.video_id : null;
  },
  read(media) {
    const ready = readyPlayer(media);
    if (!ready) return null;
    const tracks = ready.tracks.map(readTrack).filter((track) => track !== null);
    return tracks.length === ready.tracks.length ? { tracks, currentId: ready.currentId } : null;
  },
  async select(media, id) {
    const ready = readyPlayer(media);
    const track = ready?.tracks.find((candidate) => idOf(candidate) === id);
    if (!ready || !track) return false;
    call(ready.player, 'setAudioTrack', track);
    return becameCurrent(ready.player, id);
  },
};
