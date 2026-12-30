import * as v from 'valibot';
import { call, parsed, type FindPlayer } from './player';
import { readTrackList } from './track-list';

export const videoJsPlayer: FindPlayer = (media) => {
  const player: unknown = Object(media.closest('.video-js')).player;
  const videoKey = parsed(v.string(), call(player, 'currentSrc'));
  return videoKey === null ? null : { videoKey, tracks: () => readTrackList(call(player, 'audioTracks')) };
};
