import { listen } from '../shared/natives';
import type { PrefsStore } from '../shared/prefs';
import type { Snapshot, TrackList } from '../shared/protocol';
import { chooseTrack } from './choose';
import { hlsPlayer } from './hls';
import { jwPlayer } from './jwplayer';
import { languageName, numberRepeats } from './names';
import { nativePlayer } from './native';
import { netflixAudio } from './netflix';
import { ownPlayer } from './own-player';
import type { AudioPlayer, FindPlayer } from './player';
import { shakaPlayer } from './shaka';
import { videoJsPlayer } from './videojs';
import { youtubePlayer } from './youtube';

export { publishPlayer } from './own-player';

const SWITCH_LIMIT_MS = 3500;
const SWITCH_CHECK_MS = 100;

type Tracks = {
  attach(media: HTMLMediaElement): void;
  prefsChanged(all: Iterable<HTMLMediaElement>): void;
  read(media: HTMLMediaElement): Snapshot['tracks'];
  select(media: HTMLMediaElement, id: string): Promise<boolean>;
};

const players: FindPlayer[] = [
  ownPlayer,
  youtubePlayer,
  netflixAudio,
  jwPlayer,
  videoJsPlayer,
  hlsPlayer,
  shakaPlayer,
  nativePlayer,
];

const playerOf = (media: HTMLMediaElement): AudioPlayer | null => {
  for (const find of players) {
    const player = find(media);
    if (player) return player;
  }
  return null;
};

const listOf = (player: AudioPlayer | null): TrackList | null => {
  const tracks = player?.tracks() ?? [];
  const current = tracks.findIndex(({ active }) => active);
  if (tracks.length < 2 || current === -1) return null;
  const labels = numberRepeats(
    tracks.map(({ label, language }, index) => label || languageName(language) || `Track ${index + 1}`),
  );
  return {
    currentId: String(current),
    tracks: tracks.map(({ language, kind = 'unknown' }, index) => ({
      id: String(index),
      label: labels[index] ?? '',
      language,
      kind,
    })),
  };
};

const isHiddenByChrome = (media: HTMLMediaElement): boolean =>
  location.protocol === 'file:' && !('audioTracks' in media);

const becomesCurrent = async (media: HTMLMediaElement, id: string): Promise<boolean> => {
  const deadline = performance.now() + SWITCH_LIMIT_MS;
  while (listOf(playerOf(media))?.currentId !== id) {
    if (performance.now() > deadline) return false;
    await new Promise((resolve) => setTimeout(resolve, SWITCH_CHECK_MS));
  }
  return true;
};

export function createTracks(prefs: PrefsStore): Tracks {
  const settled = new WeakMap<HTMLMediaElement, string>();

  const applySaved = (media: HTMLMediaElement): void => {
    const { enabled, audio } = prefs.current();
    const player = enabled ? playerOf(media) : null;
    if (!player || settled.get(media) === player.videoKey) return;
    const list = listOf(player);
    if (!list) return;
    settled.set(media, player.videoKey);
    const track = audio && chooseTrack(list, audio);
    if (track) player.tracks()[Number(track.id)]?.choose();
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
    read: (media) => (isHiddenByChrome(media) ? 'hidden-by-chrome' : listOf(playerOf(media))),
    async select(media, id) {
      const player = playerOf(media);
      const track = listOf(player)?.tracks[Number(id)];
      if (!player || !track) return false;
      settled.set(media, player.videoKey);
      player.tracks()[Number(id)]?.choose();
      if (!(await becomesCurrent(media, id))) return false;
      const { kind, language, label } = track;
      if (kind === 'original') prefs.save({ audio: { type: 'original' } });
      else if (language !== '') prefs.save({ audio: { type: 'language', language, name: label } });
      return true;
    },
  };
}
