export const RESET_LIMIT = { grants: 4, windowMs: 3000 } as const;

export type ResetLimit = {
  grant(now: number): boolean;
  restore(): void;
};

export function createResetLimit(): ResetLimit {
  let granted: number[] = [];
  let stopped = false;

  return {
    grant(now) {
      granted = granted.filter((time) => now - time < RESET_LIMIT.windowMs);
      stopped ||= granted.length >= RESET_LIMIT.grants;
      if (!stopped) granted.push(now);
      return !stopped;
    },
    restore() {
      granted = [];
      stopped = false;
    },
  };
}
