import * as fc from 'fast-check';
import { expect, test } from 'vitest';
import { fillZoom, type Fit } from '../src/picture/fill';

const length = fc.integer({ min: 50, max: 4000 });
const size = fc.record({ width: length, height: length });
const fit = fc.constantFrom<Fit>('fill', 'contain', 'cover', 'none', 'scale-down');

const covers = (player: number, drawn: number, zoom: number): boolean => zoom === 2 || drawn * zoom >= player - 0.001;

test('the zoom stays in its limits for every size and fit', () => {
  fc.assert(
    fc.property(size, size, size, fit, (player, element, video, objectFit) => {
      const zoom = fillZoom(player, element, video, objectFit);
      expect(zoom).toBeGreaterThanOrEqual(1);
      expect(zoom).toBeLessThanOrEqual(2);
    }),
  );
});

test('a contained picture covers the player with no more zoom than necessary', () => {
  fc.assert(
    fc.property(size, size, (player, video) => {
      const zoom = fillZoom(player, player, video, 'contain');
      const scale = Math.min(player.width / video.width, player.height / video.height);
      expect(covers(player.width, video.width * scale, zoom)).toBe(true);
      expect(covers(player.height, video.height * scale, zoom)).toBe(true);
      const smaller = zoom - 0.01;
      const stillCovers =
        covers(player.width, video.width * scale, smaller) && covers(player.height, video.height * scale, smaller);
      expect(zoom === 1 || !stillCovers).toBe(true);
    }),
  );
});

test('a picture that already covers its player is not zoomed', () => {
  fc.assert(
    fc.property(size, size, (player, video) => {
      expect(fillZoom(player, player, video, 'cover')).toBeCloseTo(1, 6);
      expect(fillZoom(player, player, video, 'fill')).toBe(1);
    }),
  );
});

test('scale-down draws like none when the video fits its element, and like contain when it does not', () => {
  fc.assert(
    fc.property(size, size, size, (player, element, video) => {
      const fits = video.width <= element.width && video.height <= element.height;
      const expected = fillZoom(player, element, video, fits ? 'none' : 'contain');
      expect(fillZoom(player, element, video, 'scale-down')).toBe(expected);
    }),
  );
});
