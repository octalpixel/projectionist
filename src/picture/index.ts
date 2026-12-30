import { listen } from '../shared/natives';
import type { PrefsStore } from '../shared/prefs';
import type { Picture } from '../shared/protocol';
import { playerOf } from '../video';
import { adjust } from './adjust';
import { fillZoom, isFit, type Size } from './fill';
import { isNeutral, NEUTRAL } from './neutral';

type PictureControl = {
  attach(media: HTMLMediaElement): void;
  prefsChanged(all: Iterable<HTMLMediaElement>): void;
  read(media: HTMLMediaElement): Picture | null;
  set(media: HTMLMediaElement, picture: Picture): void;
  fill(media: HTMLMediaElement): void;
};

const isVideo = (media: HTMLMediaElement): media is HTMLVideoElement =>
  media instanceof HTMLVideoElement && media.videoWidth > 0;

const sizeOf = ({ clientWidth, clientHeight }: Element): Size => ({ width: clientWidth, height: clientHeight });

export function createPicture(prefs: PrefsStore): PictureControl {
  const adjusted = new WeakMap<HTMLMediaElement, { picture: Picture; undo(): void }>();

  const read = (media: HTMLMediaElement): Picture | null =>
    isVideo(media) ? (adjusted.get(media)?.picture ?? NEUTRAL) : null;

  const clear = (media: HTMLMediaElement): void => {
    adjusted.get(media)?.undo();
    adjusted.delete(media);
  };

  const set = (media: HTMLMediaElement, picture: Picture): void => {
    clear(media);
    if (isVideo(media) && !isNeutral(picture)) adjusted.set(media, { picture, undo: adjust(media, picture) });
  };

  return {
    attach: (media) => listen(media, 'emptied', () => clear(media)),
    prefsChanged(all) {
      if (prefs.current().enabled) return;
      for (const media of all) clear(media);
    },
    read,
    set,
    fill(media) {
      const picture = read(media);
      if (!picture || !isVideo(media) || media.clientWidth === 0 || media.clientHeight === 0) return;
      const { objectFit } = getComputedStyle(media);
      const video = { width: media.videoWidth, height: media.videoHeight };
      const fit = isFit(objectFit) ? objectFit : 'contain';
      set(media, { ...picture, zoom: fillZoom(sizeOf(playerOf(media)), sizeOf(media), video, fit) });
    },
  };
}
