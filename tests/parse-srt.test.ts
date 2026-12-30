import * as fc from 'fast-check';
import { expect, test } from 'vitest';
import type { Cue } from '../src/subtitles/cue';
import { parseSrt } from '../src/subtitles/parse-srt';

const pad = (value: number, width = 2): string => String(value).padStart(width, '0');

const stamp = (seconds: number, separator: ',' | '.'): string => {
  const total = Math.round(seconds * 1000);
  const hours = Math.floor(total / 3_600_000);
  const minutes = Math.floor((total % 3_600_000) / 60_000);
  const secs = Math.floor((total % 60_000) / 1000);
  return `${pad(hours)}:${pad(minutes)}:${pad(secs)}${separator}${pad(total % 1000, 3)}`;
};

const formatCue = (cue: Cue, index: number, separator: ',' | '.', ending: string, counter: boolean): string => {
  const body = `${stamp(cue.start, separator)} --> ${stamp(cue.end, separator)}${ending}${cue.lines.join(ending)}`;
  return counter ? `${index + 1}${ending}${body}` : body;
};

const formatSrt = (
  cues: Cue[],
  separator: ',' | '.',
  ending: string,
  counter: boolean,
  blankLine: string,
): string =>
  cues
    .map((cue, index) => formatCue(cue, index, separator, ending, counter))
    .join(`${ending}${blankLine}${ending}`);

const line = fc.stringMatching(/^[A-Za-z0-9][A-Za-z0-9.,'-]{0,23}[A-Za-z0-9]$|^[A-Za-z0-9]$/);

const cue = fc
  .record({
    startMs: fc.oneof(fc.integer({ min: 0, max: 20_000 }), fc.integer({ min: 0, max: 12 * 3_600_000 })),
    durationMs: fc.integer({ min: 100, max: 5_000 }),
    lines: fc.array(line, { minLength: 1, maxLength: 3 }),
  })
  .map(({ startMs, durationMs, lines }) => ({
    start: startMs / 1000,
    end: (startMs + durationMs) / 1000,
    lines,
  }));

const cues = fc.array(cue, { minLength: 1, maxLength: 8 }).map((items) =>
  items.toSorted((left, right) => left.start - right.start || left.end - right.end),
);

test('format then parse gives the same cues for any mix of line endings and separators', () => {
  fc.assert(
    fc.property(
      cues,
      fc.constantFrom(',', '.'),
      fc.constantFrom('\n', '\r\n', '\r'),
      fc.boolean(),
      fc.constantFrom('', ' ', '\t', '\n', '\n \n'),
      fc.boolean(),
      (items, separator, ending, counter, blankLine, reverse) => {
        const ordered = reverse ? items.toReversed() : items;
        expect(parseSrt(formatSrt(ordered, separator, ending, counter, blankLine))).toEqual(items);
      },
    ),
  );
});

const broken = fc.constantFrom(
  'only text',
  '7\n00:00:01,000 -> 00:00:02,000\nwrong arrow',
  '7\n00:00:01,000 --> 00:00:02,000',
  '7\n00:00:05,000 --> 00:00:02,000\nends before it starts',
  '7\n00:00:01,000 --> 00:00:02,000\n<i></i>',
);

test('one broken block never removes its neighbors', () => {
  fc.assert(
    fc.property(cues, cues, broken, (left, right, block) => {
      const text = [left, right].map((items) => formatSrt(items, ',', '\n', true, '')).join(`\n\n${block}\n\n`);
      const ordered = [...left, ...right].toSorted((a, b) => a.start - b.start || a.end - b.end);
      expect(parseSrt(text)).toEqual(ordered);
    }),
  );
});

test('style tags are removed from the text', () => {
  const text = '1\n00:00:01,000 --> 00:00:02,500\n{\\an8}<i>Hello</i> <font color="red">you</font>\n';
  expect(parseSrt(text)).toEqual([{ start: 1, end: 2.5, lines: ['Hello you'] }]);
});
