import { button, fold, row, slider, text, toggle, type Panel } from '../popup/elements';
import { BRIGHTNESS_LIMITS, ZOOM_LIMITS, type Command, type Picture } from '../shared/protocol';
import { isNeutral, NEUTRAL } from './neutral';

export function picturePanel(run: (command: Command) => void): Panel {
  let picture = NEUTRAL;
  const change = (part: Partial<Picture>): void => {
    picture = { ...picture, ...part };
    run({ type: 'picture.set', picture });
  };
  const zoom = slider('Zoom', ZOOM_LIMITS, (value) => change({ zoom: value }));
  const mirror = toggle('Mirror', (on) => change({ mirror: on }));
  const brightness = slider('Brightness', BRIGHTNESS_LIMITS, (value) => change({ brightness: value }));
  const reset = button('Reset picture', () => change(NEUTRAL));
  const element = fold(
    'Picture',
    row(text('Zoom'), button('Fill the player', () => run({ type: 'picture.fill' }))),
    zoom.element,
    text('Brightness'),
    brightness.element,
    row(text('Mirror'), mirror),
    reset,
  );

  return {
    element,
    update({ picture: next }) {
      element.hidden = next === null;
      if (!next) return;
      picture = next;
      zoom.show(next.zoom);
      brightness.show(next.brightness);
      mirror.checked = next.mirror;
      reset.hidden = isNeutral(next);
      if (!isNeutral(next)) element.open = true;
    },
  };
}
