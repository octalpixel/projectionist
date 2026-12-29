import * as v from 'valibot';

export const SPEED_LIMITS = { min: 0.1, max: 16, step: 0.1 } as const;
export const BOOST_LIMITS = { min: 1, max: 6, step: 0.1 } as const;

export const SpeedSchema = v.pipe(
  v.number(),
  v.minValue(SPEED_LIMITS.min),
  v.maxValue(SPEED_LIMITS.max),
);

export const BoostSchema = v.pipe(v.number(), v.minValue(BOOST_LIMITS.min), v.maxValue(BOOST_LIMITS.max));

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
  boost: BoostSchema,
  voice: v.boolean(),
  audio: v.nullable(AudioChoiceSchema),
});

export const PrefsPatchSchema = v.strictObject({
  enabled: v.exactOptional(PrefsSchema.entries.enabled),
  speed: v.exactOptional(PrefsSchema.entries.speed),
  boost: v.exactOptional(PrefsSchema.entries.boost),
  voice: v.exactOptional(PrefsSchema.entries.voice),
  audio: v.exactOptional(PrefsSchema.entries.audio),
});

export type AudioChoice = v.InferOutput<typeof AudioChoiceSchema>;
export type Prefs = v.InferOutput<typeof PrefsSchema>;
export type PrefsPatch = v.InferOutput<typeof PrefsPatchSchema>;

export const DEFAULT_PREFS: Prefs = { enabled: true, speed: null, boost: 1, voice: false, audio: null };

export type PrefsStore = {
  current(): Prefs;
  save(patch: PrefsPatch): void;
};
