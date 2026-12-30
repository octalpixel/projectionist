import * as v from 'valibot';
import { LanguageSchema, parsed, type PlayerTrack } from './player';

const TrackSchema = v.object({ language: LanguageSchema, label: v.string(), enabled: v.boolean() });

export function readTrackList(list: unknown): PlayerTrack[] {
  const tracks: object[] = Array.from(Object(list));
  return (parsed(v.array(TrackSchema), tracks) ?? []).map(({ language, label, enabled }, chosen) => ({
    language,
    label,
    active: enabled,
    choose() {
      for (const [index, track] of tracks.entries()) Reflect.set(track, 'enabled', index === chosen);
    },
  }));
}
