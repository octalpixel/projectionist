import * as fc from 'fast-check';
import * as v from 'valibot';
import { expect, test } from 'vitest';
import { BOOST_LIMITS, DEFAULT_PREFS, PrefsPatchSchema, PrefsSchema, SPEED_LIMITS } from '../src/shared/prefs';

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
      expect(v.is(PrefsSchema, { ...DEFAULT_PREFS, enabled, speed: value })).toBe(isAllowed(value));
      expect(v.is(PrefsPatchSchema, { speed: value })).toBe(isAllowed(value));
    }),
  );
});

test('saved settings accept exactly the boosts inside the limits', () => {
  const boost = fc.oneof(
    fc.double({ min: -1, max: 10 }),
    fc.constantFrom<unknown>(BOOST_LIMITS.min, BOOST_LIMITS.max, Number.POSITIVE_INFINITY, null, '2'),
  );
  fc.assert(
    fc.property(boost, (value) => {
      const allowed = typeof value === 'number' && value >= BOOST_LIMITS.min && value <= BOOST_LIMITS.max;
      expect(v.is(PrefsSchema, { ...DEFAULT_PREFS, boost: value })).toBe(allowed);
      expect(v.is(PrefsPatchSchema, { boost: value })).toBe(allowed);
    }),
  );
});

test('settings with an unknown key are rejected', () => {
  const unknownKey = fc.string().filter((key) => !(key in PrefsSchema.entries) && key !== '__proto__');
  fc.assert(
    fc.property(unknownKey, (key) => {
      expect(v.is(PrefsSchema, { ...DEFAULT_PREFS, [key]: 1 })).toBe(false);
      expect(v.is(PrefsPatchSchema, { [key]: 1 })).toBe(false);
    }),
  );
});
