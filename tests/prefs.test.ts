import * as fc from 'fast-check';
import * as v from 'valibot';
import { expect, test } from 'vitest';
import { PrefsPatchSchema, PrefsSchema, SPEED_LIMITS } from '../src/shared/prefs';

const speed = fc.oneof(
  fc.constant(null),
  fc.double({ min: -1, max: 20 }),
  fc.constantFrom(SPEED_LIMITS.min, SPEED_LIMITS.max, Number.NaN, Number.POSITIVE_INFINITY),
  fc.constantFrom<unknown>('1', undefined, {}),
);

const isAllowed = (value: unknown): boolean =>
  value === null || (typeof value === 'number' && value >= SPEED_LIMITS.min && value <= SPEED_LIMITS.max);

test('saved settings accept exactly the speeds inside the limits', () => {
  fc.assert(
    fc.property(fc.boolean(), speed, (enabled, value) => {
      expect(v.is(PrefsSchema, { enabled, speed: value, audio: null })).toBe(isAllowed(value));
      expect(v.is(PrefsPatchSchema, { speed: value })).toBe(isAllowed(value));
    }),
  );
});

test('settings with an unknown key are rejected', () => {
  const unknownKey = fc.string().filter((key) => !(key in PrefsSchema.entries) && key !== '__proto__');
  fc.assert(
    fc.property(unknownKey, (key) => {
      expect(v.is(PrefsSchema, { enabled: true, speed: null, audio: null, [key]: 1 })).toBe(false);
      expect(v.is(PrefsPatchSchema, { [key]: 1 })).toBe(false);
    }),
  );
});
