import * as v from 'valibot';

export const SPEED_LIMITS = { min: 0.1, max: 16, step: 0.1 } as const;

export const SpeedSchema = v.pipe(
  v.number(),
  v.minValue(SPEED_LIMITS.min),
  v.maxValue(SPEED_LIMITS.max),
);

export const AudioChoiceSchema = v.variant('type', [
  v.strictObject({ type: v.literal('original') }),
  v.strictObject({
    type: v.literal('language'),
    language: v.pipe(v.string(), v.minLength(1)),
    name: v.string(),
  }),
]);

export const PrefsSchema = v.strictObject({
  enabled: v.boolean(),
  speed: v.nullable(SpeedSchema),
  audio: v.nullable(AudioChoiceSchema),
});

export const PrefsPatchSchema = v.strictObject({
  enabled: v.exactOptional(PrefsSchema.entries.enabled),
  speed: v.exactOptional(PrefsSchema.entries.speed),
  audio: v.exactOptional(PrefsSchema.entries.audio),
});

export type AudioChoice = v.InferOutput<typeof AudioChoiceSchema>;
export type Prefs = v.InferOutput<typeof PrefsSchema>;
export type PrefsPatch = v.InferOutput<typeof PrefsPatchSchema>;

export const DEFAULT_PREFS: Prefs = { enabled: true, speed: null, audio: null };

export type PrefsStore = {
  current(): Prefs;
  save(patch: PrefsPatch): void;
};
