import { button, row, type Panel } from '../popup/elements';
import type { Command } from '../shared/protocol';
import { loopLabel } from './format';

export function playbackPanel(run: (command: Command) => void): Panel {
  const element = document.createElement('section');
  const heading = document.createElement('h2');
  heading.textContent = 'Playback';
  const pip = button('Picture-in-picture', () => run({ type: 'pip.toggle' }));
  const loop = button('Loop', () => run({ type: 'loop.mark' }));
  element.append(
    heading,
    row(
      button('‹ Frame', () => run({ type: 'frame.step', direction: -1 }), 'Previous frame'),
      button('Frame ›', () => run({ type: 'frame.step', direction: 1 }), 'Next frame'),
      button('Screenshot', () => run({ type: 'screenshot' })),
    ),
    row(pip, loop),
  );

  return {
    element,
    update({ playback }) {
      element.hidden = !playback.video;
      pip.ariaPressed = String(playback.pip);
      loop.ariaPressed = String(playback.loop !== null);
      loop.textContent = loopLabel(playback.loop);
      loop.ariaLabel = loop.textContent;
    },
  };
}
