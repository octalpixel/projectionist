import type { Command } from '../shared/protocol';
import { choices } from './choices';
import { create } from './elements';
import type { Panel } from './panels';

const SPEEDS = [0.75, 1, 1.25, 1.5, 1.8, 2].map((speed) => ({ id: String(speed), label: `${speed}×` }));

export function speedPanel(video: HTMLVideoElement, run: (command: Command) => Promise<unknown>): Panel {
  const speeds = choices('Speed', (id) => void run({ type: 'speed.set', speed: Number(id) }));
  const refresh = (): void => speeds.show(SPEEDS, String(video.playbackRate));
  video.addEventListener('ratechange', refresh);
  return { name: 'Speed', icon: null, element: create('div', 'panel speeds', speeds.element), refresh };
}
