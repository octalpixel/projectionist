import type { SubtitleChoice } from '../shared/prefs';
import type { SubtitleTrackName } from '../shared/protocol';
import { labelsOf, nameTracks } from '../tracks';
import type { Cue } from './cue';

export type SubtitleTrack = { language: string; label: string; cues(): AsyncIterable<Cue> };

const published = new WeakMap<HTMLMediaElement, SubtitleTrack[]>();

export function publishSubtitles(video: HTMLVideoElement, tracks: SubtitleTrack[], signal: AbortSignal): void {
  const named = nameTracks(tracks);
  const labels = labelsOf(named);
  published.set(video, named.map((track, index) => ({ ...track, label: labels[index] ?? '' })));
  signal.addEventListener('abort', () => published.delete(video));
}

export const trackOf = (media: HTMLMediaElement, id: string): SubtitleTrack | undefined =>
  published.get(media)?.[Number(id)];

export const tracksOf = (media: HTMLMediaElement): SubtitleTrackName[] =>
  (published.get(media) ?? []).map(({ label }, index) => ({ id: String(index), label }));

export function chosenTrack(media: HTMLMediaElement, choice: SubtitleChoice): string | null {
  const tracks = published.get(media) ?? [];
  const sameName = tracks.findIndex(({ label }) => label === choice.name);
  const index = sameName === -1 ? tracks.findIndex(({ language }) => language !== '' && language === choice.language) : sameName;
  return index === -1 ? null : String(index);
}
