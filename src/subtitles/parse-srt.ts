export type Cue = { start: number; end: number; lines: string[] };

const TIME = String.raw`(\d+):([0-5]\d):([0-5]\d)[,.](\d{1,3})`;
const TIMING = new RegExp(String.raw`^\s*${TIME}\s+-->\s+${TIME}`);

const secondsOf = ([hours, minutes, seconds, fraction = '']: string[]): number =>
  (Number(hours) * 3_600_000 + Number(minutes) * 60_000 + Number(seconds) * 1000 + Number(fraction.padEnd(3, '0'))) /
  1000;

const withoutTags = (line: string): string => line.replace(/<[^>]*>|\{\\[^}]*\}/g, '').trim();

const cuesIn = (block: string): Cue[] => {
  const all = block.split('\n');
  const timingAt = all.findIndex((line) => TIMING.test(line));
  const timing = TIMING.exec(all[timingAt] ?? '');
  if (!timing) return [];
  const start = secondsOf(timing.slice(1, 5));
  const end = secondsOf(timing.slice(5, 9));
  const lines = all
    .slice(timingAt + 1)
    .map(withoutTags)
    .filter((line) => line !== '');
  return start < end && lines.length > 0 ? [{ start, end, lines }] : [];
};

export const parseSrt = (text: string): Cue[] =>
  text
    .replace(/\r\n?/g, '\n')
    .split(/\n\s*\n/)
    .flatMap(cuesIn)
    .toSorted((left, right) => left.start - right.start || left.end - right.end);
