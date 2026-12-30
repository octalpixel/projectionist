import * as fc from 'fast-check';
import { expect, test } from 'vitest';
import { createResetLimit, RESET_LIMIT } from '../src/speed/reset-limit';

const { grants, windowMs } = RESET_LIMIT;
const gap = fc.oneof(
  fc.integer({ min: 0, max: windowMs / grants }),
  fc.constantFrom(windowMs / grants, windowMs / (grants - 1), windowMs),
  fc.integer({ min: 0, max: 2 * windowMs }),
);
const gaps = fc.array(gap, { minLength: 1, maxLength: 60 });

test('grants follow the limit: at most four per window, then none until restored', () => {
  fc.assert(
    fc.property(gaps, (steps) => {
      const limit = createResetLimit();
      const granted: number[] = [];
      let now = 0;
      let stopped = false;
      for (const step of steps) {
        now += step;
        const recent = granted.filter((time) => now - time < windowMs).length;
        stopped ||= recent === grants;
        expect(limit.grant(now)).toBe(!stopped);
        if (!stopped) granted.push(now);
      }
      limit.restore();
      const restored = Array.from({ length: grants + 1 }, () => limit.grant(now));
      expect(restored).toEqual([...Array.from({ length: grants }, () => true), false]);
    }),
  );
});
