import type { TrackList } from '../shared/protocol';

export type TrackAdapter = {
  videoKey(media: HTMLMediaElement): string | null;
  read(media: HTMLMediaElement): TrackList | null;
  select(media: HTMLMediaElement, id: string): Promise<boolean>;
};
