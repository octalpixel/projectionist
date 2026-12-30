import * as v from 'valibot';
import { isNetflix, netflixPlayer } from '../sites/netflix';
import { call, LanguageSchema, parsed, TextSchema, type FindPlayer } from './player';

const IdSchema = v.object({ trackId: v.string() });
const TrackSchema = v.object({ ...IdSchema.entries, bcp47: LanguageSchema, displayName: TextSchema });

export const netflixAudio: FindPlayer = () => {
  const player = isNetflix() ? netflixPlayer() : null;
  if (!player) return null;
  return {
    videoKey: location.pathname,
    tracks() {
      const current = parsed(IdSchema, call(player, 'getAudioTrack'))?.trackId;
      const tracks = parsed(v.array(v.unknown()), call(player, 'getAudioTrackList')) ?? [];
      return (parsed(v.array(TrackSchema), tracks) ?? []).map(({ trackId, bcp47, displayName }, index) => ({
        language: bcp47,
        label: displayName,
        active: trackId === current,
        choose: () => call(player, 'setAudioTrack', tracks[index]),
      }));
    },
  };
};
