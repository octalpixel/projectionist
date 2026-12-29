import type { AudioChoice } from '../shared/prefs';
import type { Track, TrackList } from '../shared/protocol';

const baseOf = (language: string): string | undefined => language.split('-')[0];

const candidates = (tracks: Track[], choice: AudioChoice): Track[] => {
  if (choice.type === 'original') return tracks.filter((track) => track.kind === 'original');
  const exact = tracks.filter((track) => track.language === choice.language);
  if (exact.length > 0) return exact;
  return tracks.filter((track) => baseOf(track.language) === baseOf(choice.language));
};

export function chooseTrack({ tracks, currentId }: TrackList, choice: AudioChoice): Track | null {
  const found = candidates(tracks, choice);
  const best = found.find((track) => track.kind !== 'auto-dub') ?? found[0];
  return best && best.id !== currentId ? best : null;
}
