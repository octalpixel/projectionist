import * as v from 'valibot';
import type { Track } from '../shared/protocol';
import { call, parsed, type FindPlayer } from './player';

const PLAYER = '#movie_player, #shorts-player';

const VideoSchema = v.object({ video_id: v.pipe(v.string(), v.minLength(1)) });
const IdSchema = v.object({ id: v.string() });
const LanguageInfoSchema = v.object({
  id: v.pipe(v.string(), v.regex(/^.+\.\d+$/)),
  name: v.string(),
  isDefault: v.boolean(),
  isAutoDubbed: v.boolean(),
});

const kindOf = (type: string, isDefault: boolean, isAutoDubbed: boolean): Track['kind'] => {
  if (isAutoDubbed) return 'auto-dub';
  if (type === '4') return 'original';
  if (type === '3') return 'dub';
  return isDefault ? 'original' : 'unknown';
};

export const youtubePlayer: FindPlayer = (media) => {
  const player = media.closest(PLAYER);
  const video = parsed(VideoSchema, call(player, 'getVideoData'));
  if (!player || !video) return null;
  return {
    videoKey: video.video_id,
    tracks() {
      if (player.classList.contains('ad-showing')) return [];
      const tracks = parsed(v.array(v.unknown()), call(player, 'getAvailableAudioTracks')) ?? [];
      const infos = tracks.map((track) => call(track, 'getLanguageInfo'));
      const current = parsed(IdSchema, call(player, 'getAudioTrack'))?.id;
      return (parsed(v.array(LanguageInfoSchema), infos) ?? []).map(({ id, name, isDefault, isAutoDubbed }, index) => {
        const split = id.lastIndexOf('.');
        return {
          language: id.slice(0, split),
          label: name,
          active: current !== undefined && parsed(IdSchema, tracks[index])?.id === current,
          kind: kindOf(id.slice(split + 1), isDefault, isAutoDubbed),
          choose: () => call(player, 'setAudioTrack', tracks[index]),
        };
      });
    },
  };
};
