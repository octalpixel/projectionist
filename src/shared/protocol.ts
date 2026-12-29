import * as v from 'valibot';
import { PrefsPatchSchema, PrefsSchema, SpeedSchema, type Prefs } from './prefs';

export const TrackSchema = v.strictObject({
  id: v.pipe(v.string(), v.minLength(1)),
  language: v.string(),
  label: v.string(),
  kind: v.picklist(['original', 'dub', 'auto-dub', 'unknown']),
});

export const TrackListSchema = v.strictObject({
  tracks: v.array(TrackSchema),
  currentId: v.string(),
});

export const CommandSchema = v.variant('type', [
  v.strictObject({ type: v.literal('speed.step'), direction: v.picklist([-1, 1]) }),
  v.strictObject({ type: v.literal('speed.set'), speed: SpeedSchema }),
  v.strictObject({ type: v.literal('speed.toggleFast') }),
  v.strictObject({ type: v.literal('speed.reset') }),
  v.strictObject({
    type: v.literal('seek'),
    seconds: v.pipe(v.number(), v.minValue(-600), v.maxValue(600)),
  }),
  v.strictObject({ type: v.literal('track.select'), id: v.pipe(v.string(), v.minLength(1)) }),
]);

export const SnapshotSchema = v.strictObject({
  speed: v.number(),
  tracks: v.nullable(TrackListSchema),
  trackError: v.boolean(),
});

export const FocusSchema = v.picklist(['here', 'elsewhere', 'none']);

export const ToPageSchema = v.variant('type', [
  v.strictObject({ type: v.literal('prefs'), prefs: PrefsSchema }),
  v.strictObject({ type: v.literal('focus'), focus: FocusSchema }),
  v.strictObject({ type: v.literal('run'), id: v.number(), command: v.nullable(CommandSchema) }),
]);

export const FromPageSchema = v.variant('type', [
  v.strictObject({ type: v.literal('active'), active: v.boolean() }),
  v.strictObject({ type: v.literal('save'), patch: PrefsPatchSchema }),
  v.strictObject({ type: v.literal('forward'), command: CommandSchema }),
  v.strictObject({
    type: v.literal('ran'),
    id: v.number(),
    snapshot: v.nullable(SnapshotSchema),
  }),
]);

export const ToFrameSchema = v.variant('type', [
  v.strictObject({ type: v.literal('frame.prefs'), prefs: PrefsSchema }),
  v.strictObject({ type: v.literal('frame.focus'), frameId: v.nullable(v.number()) }),
  v.strictObject({ type: v.literal('frame.run'), command: v.nullable(CommandSchema) }),
]);

export const ToBackgroundSchema = v.variant('type', [
  v.strictObject({ type: v.literal('frame.ready') }),
  v.strictObject({ type: v.literal('frame.active'), active: v.boolean() }),
  v.strictObject({ type: v.literal('frame.save'), patch: PrefsPatchSchema }),
  v.strictObject({ type: v.literal('frame.forward'), command: CommandSchema }),
  v.strictObject({ type: v.literal('popup.open'), tabId: v.number() }),
  v.strictObject({
    type: v.literal('popup.run'),
    tabId: v.number(),
    command: CommandSchema,
  }),
  v.strictObject({
    type: v.literal('popup.save'),
    tabId: v.number(),
    patch: PrefsPatchSchema,
  }),
]);

export const TabViewSchema = v.strictObject({
  site: v.string(),
  prefs: PrefsSchema,
  snapshot: v.nullable(SnapshotSchema),
});

export type Track = v.InferOutput<typeof TrackSchema>;
export type TrackList = v.InferOutput<typeof TrackListSchema>;
export type Command = v.InferOutput<typeof CommandSchema>;
export type Snapshot = v.InferOutput<typeof SnapshotSchema>;
export type Focus = v.InferOutput<typeof FocusSchema>;
export type ToPage = v.InferOutput<typeof ToPageSchema>;
export type FromPage = v.InferOutput<typeof FromPageSchema>;
export type ToFrame = v.InferOutput<typeof ToFrameSchema>;
export type ToBackground = v.InferOutput<typeof ToBackgroundSchema>;

export type FrameWelcome = { frameId: number; focusedFrameId: number | null; prefs: Prefs };
export type TabView = v.InferOutput<typeof TabViewSchema>;
