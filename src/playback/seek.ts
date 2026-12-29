import { isNetflix, netflixPlayer } from '../sites/netflix';

export function seekBy(media: HTMLMediaElement, seconds: number): boolean {
  if (isNetflix()) {
    const player = netflixPlayer();
    player?.seek(player.getCurrentTime() + seconds * 1000);
    return player !== null;
  }
  const { seekable } = media;
  if (seekable.length === 0) return false;
  const target = media.currentTime + seconds;
  media.currentTime = Math.min(seekable.end(seekable.length - 1), Math.max(seekable.start(0), target));
  return true;
}
