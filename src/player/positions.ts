import * as v from 'valibot';

const KEY = 'positions';
const LIMIT = 200;
const START = 0.05;
const END = 0.95;

const PositionsSchema = v.array(v.strictObject({ key: v.string(), time: v.number(), duration: v.number() }));

const keyOf = ({ name, size, lastModified }: File): string => `${name}\n${size}\n${lastModified}`;

const readAll = (): v.InferOutput<typeof PositionsSchema> =>
  v.parse(PositionsSchema, JSON.parse(localStorage.getItem(KEY) ?? '[]'));

const savedOf = (file: File) => readAll().find(({ key }) => key === keyOf(file));

export function watchedPart(file: File): number {
  const saved = savedOf(file);
  return saved ? saved.time / saved.duration : 0;
}

export function positionOf(file: File): number {
  const saved = savedOf(file);
  if (!saved) return 0;
  const watched = saved.time / saved.duration;
  return watched < START || watched > END ? 0 : saved.time;
}

export function savePosition(file: File, { currentTime, duration }: HTMLVideoElement): void {
  if (!(duration > 0)) return;
  const key = keyOf(file);
  const others = readAll().filter((position) => position.key !== key);
  localStorage.setItem(KEY, JSON.stringify([{ key, time: currentTime, duration }, ...others].slice(0, LIMIT)));
}
