import { nameTracks } from './names';
import type { AudioPlayer, FindPlayer } from './player';

const published = new WeakMap<HTMLMediaElement, AudioPlayer>();

export function publishPlayer(media: HTMLMediaElement, player: AudioPlayer, signal: AbortSignal): void {
  published.set(media, { videoKey: player.videoKey, tracks: () => nameTracks(player.tracks()) });
  signal.addEventListener('abort', () => published.delete(media));
}

export const ownPlayer: FindPlayer = (media) => published.get(media) ?? null;
