import * as v from 'valibot';

export const SPEED_LIMITS = { min: 0.1, max: 16, step: 0.1 } as const;
export const BOOST_LIMITS = { min: 1, max: 6, step: 0.1 } as const;

export const SpeedSchema = v.pipe(
  v.number(),
  v.minValue(SPEED_LIMITS.min),
  v.maxValue(SPEED_LIMITS.max),
);

export const BoostSchema = v.pipe(v.number(), v.minValue(BOOST_LIMITS.min), v.maxValue(BOOST_LIMITS.max));

const AudioChoiceSchema = v.variant('type', [
  v.strictObject({ type: v.literal('original') }),
  v.strictObject({
    type: v.literal('language'),
    language: v.pipe(v.string(), v.minLength(1)),
    name: v.string(),
  }),
]);

const SubtitleStyleSchema = v.strictObject({
  size: v.picklist(['small', 'medium', 'large']),
  background: v.boolean(),
});

const SubtitleChoiceSchema = v.strictObject({ language: v.string(), name: v.string() });

export const PrefsSchema = v.strictObject({
  enabled: v.boolean(),
  speed: v.nullable(SpeedSchema),
  boost: BoostSchema,
  voice: v.boolean(),
  audio: v.nullable(AudioChoiceSchema),
  subtitles: v.nullable(SubtitleChoiceSchema),
  subtitleStyle: SubtitleStyleSchema,
});

export const PrefsPatchSchema = v.strictObject({
  enabled: v.exactOptional(PrefsSchema.entries.enabled),
  speed: v.exactOptional(PrefsSchema.entries.speed),
  boost: v.exactOptional(PrefsSchema.entries.boost),
  voice: v.exactOptional(PrefsSchema.entries.voice),
  audio: v.exactOptional(PrefsSchema.entries.audio),
  subtitles: v.exactOptional(PrefsSchema.entries.subtitles),
  subtitleStyle: v.exactOptional(PrefsSchema.entries.subtitleStyle),
});

export type AudioChoice = v.InferOutput<typeof AudioChoiceSchema>;
export type SubtitleChoice = v.InferOutput<typeof SubtitleChoiceSchema>;
export type SubtitleStyle = v.InferOutput<typeof SubtitleStyleSchema>;
export type Prefs = v.InferOutput<typeof PrefsSchema>;
export type PrefsPatch = v.InferOutput<typeof PrefsPatchSchema>;

export const DEFAULT_PREFS: Prefs = {
  enabled: true,
  speed: null,
  boost: 1,
  voice: false,
  audio: null,
  subtitles: null,
  subtitleStyle: { size: 'medium', background: true },
};

export type PrefsStore = {
  current(): Prefs;
  save(patch: PrefsPatch): void;
};
