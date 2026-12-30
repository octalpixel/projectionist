import * as v from 'valibot';
import { watchCalls, watchLibrary } from './library';
import { call, LanguageSchema, parsed, TextSchema, type FindPlayer } from './player';

const TrackSchema = v.object({ language: LanguageSchema, label: TextSchema, active: v.boolean() });

const players = new WeakMap<HTMLMediaElement, object>();

watchLibrary('shaka', (library) =>
  watchCalls(Object(library).Player, 'attach', (player, media) => {
    if (media instanceof HTMLMediaElement) players.set(media, player);
  }),
);

const attachedPlayer = (media: HTMLMediaElement): unknown => {
  const player = players.get(media);
  return call(player, 'getMediaElement') === media ? player : null;
};

const uiPlayer = (media: HTMLMediaElement): unknown => call(call(Object(media).ui, 'getControls'), 'getPlayer');

export const shakaPlayer: FindPlayer = (media) => {
  const player = uiPlayer(media) ?? attachedPlayer(media);
  const videoKey = parsed(v.string(), call(player, 'getAssetUri'));
  if (videoKey === null) return null;
  return {
    videoKey,
    tracks() {
      const tracks = parsed(v.array(v.unknown()), call(player, 'getAudioTracks')) ?? [];
      return (parsed(v.array(TrackSchema), tracks) ?? []).map((track, index) => ({
        ...track,
        choose: () => call(player, 'selectAudioTrack', tracks[index]),
      }));
    },
  };
};
