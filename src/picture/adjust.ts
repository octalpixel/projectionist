import type { Picture } from '../shared/protocol';

const PLAYER = '#movie_player, #shorts-player';

let nextId = 0;

export function playerOf(video: HTMLVideoElement): Element {
  const root = video.getRootNode();
  const fullscreen = root instanceof Document || root instanceof ShadowRoot ? root.fullscreenElement : null;
  if (fullscreen?.contains(video)) return fullscreen;
  return video.closest(PLAYER) ?? video.parentElement ?? video;
}

export function adjust(video: HTMLVideoElement, { zoom, mirror, brightness }: Picture): () => void {
  const root = video.getRootNode();
  if (!(root instanceof Document || root instanceof ShadowRoot)) return () => {};
  const id = nextId++;
  const adjusted = `data-video-toolkit-picture-${id}`;
  const clipped = `data-video-toolkit-player-${id}`;
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(`
    [${adjusted}] {
      scale: ${mirror ? -zoom : zoom} ${zoom} !important;
      filter: brightness(${brightness}) !important;
    }
    [${clipped}] { overflow: clip !important; }
  `);

  let player: Element | undefined;
  const clip = (): void => {
    player?.removeAttribute(clipped);
    player = playerOf(video);
    if (player !== video) player.setAttribute(clipped, '');
  };

  root.adoptedStyleSheets.push(sheet);
  video.setAttribute(adjusted, '');
  clip();
  document.addEventListener('fullscreenchange', clip);

  return () => {
    document.removeEventListener('fullscreenchange', clip);
    player?.removeAttribute(clipped);
    video.removeAttribute(adjusted);
    root.adoptedStyleSheets = root.adoptedStyleSheets.filter((other) => other !== sheet);
  };
}
