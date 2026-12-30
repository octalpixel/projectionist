import * as v from 'valibot';
import type { Track } from '../shared/protocol';

export type PlayerTrack = {
  language: string;
  label: string;
  active: boolean;
  kind?: Track['kind'];
  choose(): void;
};

export type AudioPlayer = { videoKey: string; tracks(): PlayerTrack[] };

export type FindPlayer = (media: HTMLMediaElement) => AudioPlayer | null;

export const TextSchema = v.nullish(v.string(), '');

export const LanguageSchema = v.pipe(
  TextSchema,
  v.transform((language) => (language === 'und' ? '' : language)),
);

export const parsed = <Schema extends v.GenericSchema>(schema: Schema, value: unknown): v.InferOutput<Schema> | null => {
  const result = v.safeParse(schema, value);
  return result.success ? result.output : null;
};

export const call = (target: unknown, method: string, ...args: unknown[]): unknown => {
  if ((typeof target !== 'object' && typeof target !== 'function') || target === null) return undefined;
  const found: unknown = Reflect.get(target, method);
  if (typeof found !== 'function') return undefined;
  try {
    return Reflect.apply(found, target, args);
  } catch {
    return undefined;
  }
};
