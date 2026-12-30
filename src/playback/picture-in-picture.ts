import type { Outcome } from '../shared/outcome';

export function isInPictureInPicture(media: HTMLMediaElement): boolean {
  const root = media.getRootNode();
  return (root instanceof Document || root instanceof ShadowRoot) && root.pictureInPictureElement === media;
}

export async function togglePictureInPicture(media: HTMLMediaElement): Promise<Outcome> {
  if (!(media instanceof HTMLVideoElement) || media.readyState === HTMLMediaElement.HAVE_NOTHING) return null;
  if (isInPictureInPicture(media)) {
    await document.exitPictureInPicture();
    return null;
  }
  try {
    await media.requestPictureInPicture();
    return null;
  } catch (error) {
    const needsClick = error instanceof DOMException && error.name === 'NotAllowedError';
    return { error: needsClick ? 'Click the video, then try again.' : 'This site blocks picture-in-picture.' };
  }
}
