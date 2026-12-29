import * as fc from 'fast-check';
import { expect, test } from 'vitest';
import { createResetLimit, RESET_LIMIT } from '../src/speed/reset-limit';

const gaps = fc.array(fc.integer({ min: 0, max: 2 * RESET_LIMIT.windowMs }), { maxLength: 60 });

test('grants follow the limit: at most four per window, then none until restored', () => {
  fc.assert(
    fc.property(gaps, (steps) => {
      const limit = createResetLimit();
      const granted: number[] = [];
      let now = 0;
      let stopped = false;
      for (const step of steps) {
        now += step;
        const recent = granted.filter((time) => now - time < RESET_LIMIT.windowMs).length;
        stopped ||= recent === RESET_LIMIT.grants;
        expect(limit.grant(now)).toBe(!stopped);
        if (!stopped) granted.push(now);
      }
      limit.restore();
      expect(limit.grant(now)).toBe(true);
    }),
  );
});
