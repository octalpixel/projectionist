import { button } from '../popup/elements';
import { formatSpeed } from '../speed';
import { create, fill, iconButton, range, setIcon } from './elements';
import { formatTime } from './format-time';
import type { Panel, Panels } from './panels';

const SEEK_S = 10;
const VOLUME_STEP = 0.05;

type Controls = { element: HTMLElement; render(title: string, hasNext: boolean): void };

export function createControls(
  video: HTMLVideoElement,
  player: HTMLElement,
  panels: Panels,
  menus: Panel[],
  goNext: () => void,
): Controls {
  const togglePlay = (): void => {
    if (video.paused) void video.play();
    else video.pause();
  };
  const seekBy = (seconds: number): void => {
    video.currentTime = Math.min(Math.max(video.currentTime + seconds, 0), video.duration || 0);
  };
  const toggleMuted = (): void => {
    video.muted = !video.muted;
  };
  const setVolume = (volume: number): void => {
    video.volume = Math.min(Math.max(volume, 0), 1);
    video.muted = video.volume === 0;
  };
  const toggleFullscreen = (): void => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void player.requestFullscreen();
  };

  const title = create('p', 'title');
  const position = range('Position');
  position.step = '0.1';
  const remaining = create('span', 'time');
  const pointed = create('span', 'pointed');
  const play = iconButton('play', 'Play', togglePlay, 'Space');
  const mute = iconButton('loud', 'Mute', toggleMuted, 'M');
  const volume = range('Volume');
  volume.step = '0.01';
  const next = iconButton('next', 'Next', goNext, 'N');
  const fullscreen = iconButton('fullscreen', 'Fullscreen', toggleFullscreen, 'F');
  const openers = menus.map((panel) => {
    const toggle = (): void => panels.toggle(panel);
    const opener = panel.icon
      ? iconButton(panel.icon, panel.name, toggle)
      : button(formatSpeed(video.playbackRate), toggle, panel.name);
    return { panel, opener };
  });

  const showTime = (): void => {
    const { currentTime, duration } = video;
    const known = duration || 0;
    fill(position, currentTime, known);
    position.ariaValueText = `${formatTime(currentTime)} of ${formatTime(known)}`;
    remaining.textContent = `−${formatTime(known - currentTime)}`;
  };
  const showPlay = (): void => setIcon(play, video.paused ? 'play' : 'pause', video.paused ? 'Play' : 'Pause', 'Space');
  const showVolume = (): void => {
    const level = video.muted ? 0 : video.volume;
    fill(volume, level, 1);
    setIcon(mute, level === 0 ? 'muted' : 'loud', level === 0 ? 'Unmute' : 'Mute', 'M');
  };

  position.addEventListener('input', () => {
    video.currentTime = position.valueAsNumber;
    showTime();
  });
  position.addEventListener('pointermove', ({ clientX }) => {
    const box = position.getBoundingClientRect();
    const part = Math.min(Math.max((clientX - box.left) / box.width, 0), 1);
    pointed.textContent = formatTime(part * (video.duration || 0));
    pointed.style.left = `${part * 100}%`;
  });
  volume.addEventListener('input', () => setVolume(volume.valueAsNumber));
  for (const type of ['timeupdate', 'durationchange', 'seeking', 'emptied']) video.addEventListener(type, showTime);
  for (const type of ['play', 'pause', 'emptied']) video.addEventListener(type, showPlay);
  video.addEventListener('volumechange', showVolume);
  video.addEventListener('ratechange', () => {
    for (const { panel, opener } of openers) if (!panel.icon) opener.textContent = formatSpeed(video.playbackRate);
  });
  video.addEventListener('click', () => (panels.isOpen() ? panels.close() : togglePlay()));
  video.addEventListener('dblclick', toggleFullscreen);
  document.addEventListener('fullscreenchange', () => {
    const isFull = document.fullscreenElement !== null;
    setIcon(fullscreen, isFull ? 'window' : 'fullscreen', isFull ? 'Exit fullscreen' : 'Fullscreen', 'F');
  });
  panels.changed(() => {
    for (const { panel, opener } of openers) opener.ariaExpanded = String(!panel.element.hidden);
  });

  const keys: Readonly<Record<string, () => void>> = {
    Space: togglePlay,
    KeyK: togglePlay,
    KeyF: toggleFullscreen,
    KeyM: toggleMuted,
    KeyN: goNext,
    ArrowLeft: () => seekBy(-SEEK_S),
    ArrowRight: () => seekBy(SEEK_S),
    ArrowUp: () => setVolume(video.volume + VOLUME_STEP),
    ArrowDown: () => setVolume(video.volume - VOLUME_STEP),
    Escape: () => {
      const left = openers.find(({ panel }) => panel.element.querySelector(':focus-visible'));
      panels.close();
      left?.opener.focus();
    },
  };
  document.addEventListener('keydown', (event) => {
    const act = keys[event.code];
    if (!act || element.hidden || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    if (event.code === 'Space' && document.querySelector('button:focus-visible')) return;
    if (event.target === volume && event.code.startsWith('Arrow')) return;
    event.preventDefault();
    act();
  });

  showTime();
  showVolume();
  const element = create(
    'div',
    'bar',
    title,
    create('div', 'line', create('div', 'seek', position, pointed), remaining),
    create(
      'div',
      'buttons',
      play,
      iconButton('back', 'Back 10 seconds', () => seekBy(-SEEK_S), '←'),
      iconButton('forward', 'Forward 10 seconds', () => seekBy(SEEK_S), '→'),
      create('span', 'volume', mute, volume),
      create('span', 'space'),
      next,
      ...openers.map(({ opener }) => opener),
      fullscreen,
    ),
  );
  element.addEventListener('mousedown', (event) => {
    if (!(event.target instanceof HTMLInputElement)) event.preventDefault();
  });
  return {
    element,
    render(name, hasNext) {
      title.textContent = name;
      next.disabled = !hasNext;
    },
  };
}
