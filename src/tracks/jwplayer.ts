import * as v from 'valibot';
import { call, LanguageSchema, parsed, TextSchema, type FindPlayer } from './player';

const ItemSchema = v.object({ file: v.string() });
const TracksSchema = v.array(v.object({ language: LanguageSchema, name: TextSchema }));

export const jwPlayer: FindPlayer = (media) => {
  const container = media.closest('.jwplayer');
  if (!container) return null;
  const player = call(window, 'jwplayer', container.id);
  const item = parsed(ItemSchema, call(player, 'getPlaylistItem'));
  if (!item) return null;
  return {
    videoKey: item.file,
    tracks() {
      const current = call(player, 'getCurrentAudioTrack');
      return (parsed(TracksSchema, call(player, 'getAudioTracks')) ?? []).map(({ language, name }, index) => ({
        language,
        label: name,
        active: index === current,
        choose: () => call(player, 'setCurrentAudioTrack', index),
      }));
    },
  };
};
