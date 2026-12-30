import * as fc from 'fast-check';
import { AudioSample } from 'mediabunny';
import { expect, test } from 'vitest';
import { toStereo } from '../src/player/stereo';

const FRAMES = 16;

const mix = (levels: number[]): { left: number; right: number } => {
  const data = Float32Array.from({ length: FRAMES * levels.length }, (_, index) => levels[index % levels.length] ?? 0);
  const stereo = toStereo(
    new AudioSample({ data, format: 'f32', numberOfChannels: levels.length, sampleRate: 48_000, timestamp: 0 }),
  );
  const [left, right] = [0, 1].map((planeIndex) => {
    const plane = new Float32Array(FRAMES);
    stereo.copyTo(plane, { format: 'f32-planar', planeIndex });
    return plane[FRAMES - 1] ?? 0;
  });
  return { left: left ?? 0, right: right ?? 0 };
};

test('full level on every speaker does not clip', () => {
  fc.assert(
    fc.property(fc.array(fc.constantFrom(-1, 0, 1), { minLength: 3, maxLength: 8 }), (levels) => {
      const { left, right } = mix(levels);
      expect(Math.max(Math.abs(left), Math.abs(right))).toBeLessThanOrEqual(1.0001);
    }),
  );
});

test.each([5, 6, 7, 8])('speech in the center of %i channels is equally loud on both sides', (count) => {
  const { left, right } = mix(Array.from({ length: count }, (_, index) => (index === 2 ? 1 : 0)));
  expect(left).toBeGreaterThan(0.2);
  expect(right).toBeCloseTo(left);
});

test.each([5, 6, 7, 8])('the front and side speakers of %i channels stay on their side', (count) => {
  for (const [channel, near] of [[0, 'left'], [1, 'right'], [count - 2, 'left'], [count - 1, 'right']] as const) {
    const sides = mix(Array.from({ length: count }, (_, index) => (index === channel ? 1 : 0)));
    expect(sides[near]).toBeGreaterThan(0.2);
    expect(sides[near === 'left' ? 'right' : 'left']).toBe(0);
  }
});
