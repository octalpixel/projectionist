import { listen } from '../shared/natives';
import type { PrefsStore } from '../shared/prefs';
import type { TrackList } from '../shared/protocol';
import type { TrackAdapter } from './adapter';
import { chooseTrack } from './choose';
import { youtubeTracks } from './youtube';

type Tracks = {
  attach(media: HTMLMediaElement): void;
  prefsChanged(all: Iterable<HTMLMediaElement>): void;
  read(media: HTMLMediaElement): TrackList | null;
  select(media: HTMLMediaElement, id: string): Promise<boolean>;
};

const adapters: TrackAdapter[] = [youtubeTracks];

export function createTracks(prefs: PrefsStore): Tracks {
  const settled = new WeakMap<HTMLMediaElement, string | null>();

  const adapterFor = (media: HTMLMediaElement): TrackAdapter | undefined =>
    adapters.find((adapter) => adapter.videoKey(media) !== null);

  const applySaved = (media: HTMLMediaElement): void => {
    const { enabled, audio } = prefs.current();
    const adapter = enabled ? adapterFor(media) : undefined;
    if (!adapter || settled.get(media) === adapter.videoKey(media)) return;
    const list = adapter.read(media);
    if (!list) return;
    settled.set(media, adapter.videoKey(media));
    const track = audio && chooseTrack(list, audio);
    if (track) void adapter.select(media, track.id);
  };

  return {
    attach(media) {
      listen(media, 'playing', () => applySaved(media));
      listen(media, 'timeupdate', () => applySaved(media));
      applySaved(media);
    },
    prefsChanged(all) {
      for (const media of all) applySaved(media);
    },
    read: (media) => adapterFor(media)?.read(media) ?? null,
    async select(media, id) {
      const adapter = adapterFor(media);
      const track = adapter?.read(media)?.tracks.find((candidate) => candidate.id === id);
      if (!adapter || !track) return false;
      settled.set(media, adapter.videoKey(media));
      if (!(await adapter.select(media, id))) return false;
      const { kind, language, label } = track;
      prefs.save({ audio: kind === 'original' ? { type: 'original' } : { type: 'language', language, name: label } });
      return true;
    },
  };
}
