import * as v from 'valibot';
import { watchCalls, watchLibrary } from './library';
import { LanguageSchema, parsed, TextSchema, type FindPlayer } from './player';

const HlsSchema = v.object({
  media: v.instance(HTMLMediaElement),
  url: v.string(),
  audioTrack: v.number(),
  audioTracks: v.array(v.object({ name: TextSchema, lang: LanguageSchema })),
});

const players = new WeakMap<HTMLMediaElement, object>();

watchLibrary('Hls', (library) =>
  watchCalls(library, 'attachMedia', (player, argument) => {
    const media = argument instanceof HTMLMediaElement ? argument : parsed(HlsSchema.entries.media, Object(argument).media);
    if (media) players.set(media, player);
  }),
);

export const hlsPlayer: FindPlayer = (media) => {
  const player = players.get(media);
  const state = parsed(HlsSchema, player);
  if (!player || state?.media !== media) return null;
  return {
    videoKey: state.url,
    tracks: () =>
      state.audioTracks.map(({ name, lang }, index) => ({
        language: lang,
        label: name,
        active: index === state.audioTrack,
        choose: () => Reflect.set(player, 'audioTrack', index),
      })),
  };
};
