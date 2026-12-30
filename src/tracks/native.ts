import { nameTracks } from './names';
import type { FindPlayer } from './player';
import { readTrackList } from './track-list';

export const nativePlayer: FindPlayer = (media) => ({
  videoKey: media.currentSrc,
  tracks: () => nameTracks(readTrackList(Reflect.get(media, 'audioTracks'))),
});
