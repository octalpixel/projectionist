const hasSize = ({ clientWidth, clientHeight }: Element): boolean => clientWidth > 0 && clientHeight > 0;

export function playerOf(video: HTMLVideoElement): Element {
  const root = video.getRootNode();
  const fullscreen = root instanceof Document || root instanceof ShadowRoot ? root.fullscreenElement : null;
  if (fullscreen?.contains(video)) return fullscreen;
  let player = video.parentElement;
  while (player && player !== document.body && !hasSize(player)) player = player.parentElement;
  return player && player !== document.body ? player : video;
}
