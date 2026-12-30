import { languageName } from './names';
import type { FindPlayer } from './player';
import { readTrackList } from './track-list';

export const nativePlayer: FindPlayer = (media) => ({
  videoKey: media.currentSrc,
  tracks() {
    const tracks = readTrackList(Reflect.get(media, 'audioTracks'));
    const titlesDiffer = new Set(tracks.map(({ label }) => label)).size > 1;
    return tracks.map((track) => {
      const parts = [languageName(track.language), titlesDiffer ? track.label : ''].filter(Boolean);
      return { ...track, label: [...new Set(parts)].join(' · ') };
    });
  },
});
