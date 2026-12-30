import { isNetflix, netflixPlayer } from '../sites/netflix';

export function seekTo(media: HTMLMediaElement, seconds: number): boolean {
  if (isNetflix()) {
    const player = netflixPlayer();
    player?.seek(seconds * 1000);
    return player !== null;
  }
  const { seekable } = media;
  if (seekable.length === 0) return false;
  media.currentTime = Math.min(seekable.end(seekable.length - 1), Math.max(seekable.start(0), seconds));
  return true;
}

export function seekBy(media: HTMLMediaElement, seconds: number): boolean {
  if (isNetflix()) {
    const player = netflixPlayer();
    player?.seek(player.getCurrentTime() + seconds * 1000);
    return player !== null;
  }
  return seekTo(media, media.currentTime + seconds);
}
