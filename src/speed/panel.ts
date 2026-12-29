import { button, row, slider, type Panel } from '../popup/elements';
import type { Command } from '../shared/protocol';
import { formatSpeed } from './format';

const PRESETS = [1, 1.25, 1.5, 1.8, 2];

export function speedPanel(run: (command: Command) => void): Panel {
  const element = document.createElement('section');
  const readout = document.createElement('output');
  readout.ariaLabel = 'Current speed';
  const range = slider('Speed', { min: 0.5, max: 4, step: 0.1 }, (speed) => run({ type: 'speed.set', speed }));
  const presets = PRESETS.map((speed) => ({
    speed,
    element: button(formatSpeed(speed), () => run({ type: 'speed.set', speed })),
  }));

  element.append(
    row(
      readout,
      button('−', () => run({ type: 'speed.step', direction: -1 }), 'Slower'),
      button('+', () => run({ type: 'speed.step', direction: 1 }), 'Faster'),
    ),
    range.element,
    row(...presets.map((preset) => preset.element)),
  );

  return {
    element,
    update({ speed }) {
      readout.textContent = formatSpeed(speed);
      range.show(speed);
      for (const preset of presets) preset.element.ariaPressed = String(preset.speed === speed);
    },
  };
}
