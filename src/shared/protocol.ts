import * as v from 'valibot';
import { BoostSchema, PrefsPatchSchema, PrefsSchema, SpeedSchema, type Prefs } from './prefs';

const SoundRouteSchema = v.picklist(['page', 'waiting', 'tab', 'silent']);

const SoundLevelSchema = v.strictObject({ boost: BoostSchema, voice: v.boolean() });

export const ZOOM_LIMITS = { min: 1, max: 2, step: 0.01 } as const;
export const BRIGHTNESS_LIMITS = { min: 0.5, max: 2, step: 0.01 } as const;

const PictureSchema = v.strictObject({
  zoom: v.pipe(v.number(), v.minValue(ZOOM_LIMITS.min), v.maxValue(ZOOM_LIMITS.max)),
  mirror: v.boolean(),
  brightness: v.pipe(v.number(), v.minValue(BRIGHTNESS_LIMITS.min), v.maxValue(BRIGHTNESS_LIMITS.max)),
});

export const TrackSchema = v.strictObject({
  id: v.pipe(v.string(), v.minLength(1)),
  language: v.string(),
  label: v.string(),
  kind: v.picklist(['original', 'dub', 'auto-dub', 'unknown']),
});

const TrackListSchema = v.strictObject({
  tracks: v.array(TrackSchema),
  currentId: v.string(),
});

const CommandSchema = v.variant('type', [
  v.strictObject({ type: v.literal('speed.step'), direction: v.picklist([-1, 1]) }),
  v.strictObject({ type: v.literal('speed.set'), speed: SpeedSchema }),
  v.strictObject({ type: v.literal('speed.toggleFast') }),
  v.strictObject({ type: v.literal('speed.reset') }),
  v.strictObject({
    type: v.literal('seek'),
    seconds: v.pipe(v.number(), v.minValue(-600), v.maxValue(600)),
  }),
  v.strictObject({ type: v.literal('track.select'), id: v.pipe(v.string(), v.minLength(1)) }),
  v.strictObject({ type: v.literal('pip.toggle') }),
  v.strictObject({ type: v.literal('loop.mark') }),
  v.strictObject({ type: v.literal('frame.step'), direction: v.picklist([-1, 1]) }),
  v.strictObject({ type: v.literal('screenshot') }),
  v.strictObject({ type: v.literal('picture.set'), picture: PictureSchema }),
  v.strictObject({ type: v.literal('picture.fill') }),
  v.strictObject({ type: v.literal('subtitles.load'), name: v.string(), text: v.string() }),
  v.strictObject({ type: v.literal('subtitles.select'), id: v.string() }),
  v.strictObject({ type: v.literal('subtitles.shift'), seconds: v.number() }),
  v.strictObject({ type: v.literal('subtitles.clear') }),
]);

const SubtitleTrackNameSchema = v.strictObject({ id: v.string(), label: v.string() });

const LoopSchema = v.strictObject({
  start: v.number(),
  end: v.nullable(v.number()),
});

const PlaybackSchema = v.strictObject({
  video: v.boolean(),
  pip: v.boolean(),
  loop: v.nullable(LoopSchema),
});

export const SnapshotSchema = v.strictObject({
  speed: v.number(),
  soundRoute: SoundRouteSchema,
  tracks: v.nullable(v.union([TrackListSchema, v.literal('hidden-by-chrome')])),
  error: v.nullable(v.string()),
  playback: PlaybackSchema,
  picture: v.nullable(PictureSchema),
  subtitles: v.strictObject({
    tracks: v.array(SubtitleTrackNameSchema),
    shown: v.nullable(v.strictObject({ id: v.nullable(v.string()), name: v.string(), offset: v.number() })),
  }),
});

const FocusSchema = v.picklist(['here', 'elsewhere', 'none']);

export const ToPageSchema = v.variant('type', [
  v.strictObject({ type: v.literal('prefs'), prefs: PrefsSchema }),
  v.strictObject({ type: v.literal('focus'), focus: FocusSchema }),
  v.strictObject({ type: v.literal('captured'), captured: v.boolean() }),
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
  v.strictObject({ to: v.literal('frame'), type: v.literal('frame.prefs'), prefs: PrefsSchema }),
  v.strictObject({ to: v.literal('frame'), type: v.literal('frame.focus'), frameId: v.nullable(v.number()) }),
  v.strictObject({ to: v.literal('frame'), type: v.literal('frame.captured'), captured: v.boolean() }),
  v.strictObject({ to: v.literal('frame'), type: v.literal('frame.run'), command: v.nullable(CommandSchema) }),
]);

export const ToBackgroundSchema = v.variant('type', [
  v.strictObject({ to: v.literal('background'), type: v.literal('frame.ready') }),
  v.strictObject({ to: v.literal('background'), type: v.literal('frame.active'), active: v.boolean() }),
  v.strictObject({ to: v.literal('background'), type: v.literal('frame.save'), patch: PrefsPatchSchema }),
  v.strictObject({ to: v.literal('background'), type: v.literal('frame.forward'), command: CommandSchema }),
  v.strictObject({ to: v.literal('background'), type: v.literal('popup.open'), tabId: v.number() }),
  v.strictObject({
    to: v.literal('background'),
    type: v.literal('popup.save'),
    tabId: v.number(),
    patch: PrefsPatchSchema,
  }),
  v.strictObject({ to: v.literal('background'), type: v.literal('popup.capture'), tabId: v.number() }),
  v.strictObject({ to: v.literal('background'), type: v.literal('popup.release'), tabId: v.number() }),
]);

export const ToOffscreenSchema = v.variant('type', [
  v.strictObject({
    to: v.literal('offscreen'),
    type: v.literal('offscreen.start'),
    tabId: v.number(),
    streamId: v.string(),
    level: SoundLevelSchema,
  }),
  v.strictObject({
    to: v.literal('offscreen'),
    type: v.literal('offscreen.level'),
    tabId: v.number(),
    level: SoundLevelSchema,
  }),
  v.strictObject({ to: v.literal('offscreen'), type: v.literal('offscreen.stop'), tabId: v.number() }),
]);

export const TabViewSchema = v.strictObject({
  site: v.string(),
  prefs: PrefsSchema,
  snapshot: v.nullable(SnapshotSchema),
  captured: v.boolean(),
  focusedFrameId: v.nullable(v.number()),
});

export type SoundRoute = v.InferOutput<typeof SoundRouteSchema>;
export type SoundLevel = v.InferOutput<typeof SoundLevelSchema>;
export type ToOffscreen = v.InferOutput<typeof ToOffscreenSchema>;
export type Track = v.InferOutput<typeof TrackSchema>;
export type TrackList = v.InferOutput<typeof TrackListSchema>;
export type SubtitleTrackName = v.InferOutput<typeof SubtitleTrackNameSchema>;
export type Loop = v.InferOutput<typeof LoopSchema>;
export type Picture = v.InferOutput<typeof PictureSchema>;
export type Command = v.InferOutput<typeof CommandSchema>;
export type Snapshot = v.InferOutput<typeof SnapshotSchema>;
export type Focus = v.InferOutput<typeof FocusSchema>;
export type ToPage = v.InferOutput<typeof ToPageSchema>;
export type FromPage = v.InferOutput<typeof FromPageSchema>;
export type ToFrame = v.InferOutput<typeof ToFrameSchema>;
export type ToBackground = v.InferOutput<typeof ToBackgroundSchema>;

export type FrameWelcome = {
  frameId: number;
  focusedFrameId: number | null;
  prefs: Prefs;
  captured: boolean;
};
export type TabView = v.InferOutput<typeof TabViewSchema>;
