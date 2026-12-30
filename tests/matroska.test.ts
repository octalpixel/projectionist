import { deflateSync } from 'node:zlib';
import * as fc from 'fast-check';
import { expect, test } from 'vitest';
import type { Cue } from '../src/subtitles/cue';
import { subtitlesInside } from '../src/subtitles/matroska';

type Part = Uint8Array;

const join = (...parts: Part[]): Part => new Uint8Array(Buffer.concat(parts));
const text = (value: string): Part => new TextEncoder().encode(value);

const bigEndian = (value: number, length: number): Part =>
  Uint8Array.from({ length }, (_, index) => Math.floor(value / 256 ** (length - 1 - index)) % 256);

const uint = (value: number): Part => bigEndian(value, Math.max(1, Math.ceil(Math.log2(value + 1) / 8)));

const id = (value: number): Part => uint(value);

const element = (name: number, ...content: Part[]): Part => {
  const body = join(...content);
  const size = bigEndian(body.length, 4);
  size[0] = (size[0] ?? 0) | 0x10;
  return join(id(name), size, body);
};

const openEnded = (name: number, ...content: Part[]): Part =>
  join(id(name), Uint8Array.of(0x01, 255, 255, 255, 255, 255, 255, 255), ...content);

const TRACK = 200;

type Packing = 'none' | 'zlib' | 'zlib by default' | 'removed start';

const encodings = (packing: Packing): Part => {
  if (packing === 'none') return new Uint8Array();
  const methods = {
    zlib: [element(0x4254, uint(0))],
    'zlib by default': [],
    'removed start': [element(0x4254, uint(3)), element(0x4255, text('<i>'))],
  };
  return element(0x6d80, element(0x6240, element(0x5034, ...methods[packing])));
};

const pack = (packing: Packing, line: string): Part => {
  if (packing === 'none') return text(line);
  return packing === 'removed start' ? text(line) : new Uint8Array(deflateSync(line));
};

const subtitleTrack = (codec: string, packing: Packing): Part =>
  element(
    0xae,
    element(0xd7, uint(TRACK)),
    element(0x86, text(codec)),
    element(0x22b59c, text('ger')),
    element(0x536e, text('Signs')),
    encodings(packing),
  );

const fileWith = (container: typeof element, scale: number, track: Part, clusters: Part[]): Blob =>
  new Blob([
    new Uint8Array(
      join(
        element(0x1a45dfa3, element(0x4282, text('matroska'))),
        container(
          0x18538067,
          element(0xec, new Uint8Array(50)),
          element(0x1549a966, element(0x2ad7b1, uint(scale))),
          element(0x1654ae6b, element(0xae, element(0xd7, uint(1)), element(0x86, text('V_VP9'))), track),
          ...clusters,
        ),
      ),
    ),
  ]);

const block = (track: number, ticks: number, data: Part): Part =>
  element(0xa1, track < 127 ? Uint8Array.of(0x80 | track) : Uint8Array.of(0x40, track), bigEndian(ticks & 0xffff, 2), Uint8Array.of(0), data);

const read = async (file: Blob): Promise<Cue[]> => {
  const [track] = await subtitlesInside(file);
  const cues: Cue[] = [];
  for await (const cue of track?.cues() ?? []) cues.push(cue);
  return cues;
};

const word = fc.stringMatching(/^[A-Za-z0-9ä][A-Za-z0-9 .,'ß]{0,20}[A-Za-z0-9]$/);

const item = fc.record({
  cluster: fc.integer({ min: 0, max: 5_000_000 }),
  ticks: fc.integer({ min: -30_000, max: 30_000 }),
  duration: fc.integer({ min: 1, max: 20_000 }),
  lines: fc.array(word, { minLength: 1, maxLength: 3 }),
});

test('every line comes back with its time, for any way to write the file', async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.array(item, { maxLength: 6 }),
      fc.constantFrom<Packing[]>('none', 'zlib', 'zlib by default', 'removed start'),
      fc.constantFrom(element, openEnded),
      fc.constantFrom(element, openEnded),
      fc.constantFrom(1_000_000, 100_000),
      fc.boolean(),
      async (items, packing, segment, cluster, scale, durationFirst) => {
        const clusters = items.map((entry) => {
          const parts = [
            block(TRACK, entry.ticks, pack(packing, entry.lines.join('\n'))),
            element(0x9b, uint(entry.duration)),
          ];
          return cluster(
            0x1f43b675,
            element(0xe7, uint(entry.cluster)),
            element(0xa3, Uint8Array.of(0x81, 0, 0, 0), new Uint8Array(300)),
            element(0xa0, block(1, 0, text('picture')), element(0x9b, uint(40))),
            element(0xa0, ...(durationFirst ? parts.toReversed() : parts)),
          );
        });
        const cues = await read(fileWith(segment, scale, subtitleTrack('S_TEXT/UTF8', packing), clusters));
        const seconds = (ticks: number): number => (ticks * scale) / 1_000_000_000;
        expect(cues).toEqual(
          items.map(({ cluster: from, ticks, duration, lines }) => ({
            start: seconds(from + ticks),
            end: seconds(from + ticks + duration),
            lines,
          })),
        );
      },
    ),
  );
});

test('a file that is cut off gives the lines before the cut', async () => {
  const one = (ticks: number): Part =>
    element(
      0x1f43b675,
      element(0xe7, uint(ticks)),
      element(0xa0, block(TRACK, 0, text(`Line ${ticks}`)), element(0x9b, uint(1000))),
    );
  const file = fileWith(element, 1_000_000, subtitleTrack('S_TEXT/UTF8', 'none'), [one(1000), one(2000), one(3000)]);
  await fc.assert(
    fc.asyncProperty(fc.integer({ min: 0, max: file.size }), async (size) => {
      const all = await read(file);
      const some = await read(file.slice(0, size));
      expect(all.slice(0, some.length)).toEqual(some);
    }),
  );
});

test.each([
  ['S_TEXT/ASS', '1,0,Default,,0,0,0,,{\\an8\\i1}Yes, {note}one\\Ntwo\\hthree', ['Yes, one', 'two three']],
  ['S_TEXT/SSA', '1,0,Default,,0,0,0,,Plain', ['Plain']],
  ['S_TEXT/WEBVTT', '<c.yellow>1 &lt; 2</c> &amp; <00:00:01.000>3', ['1 < 2 & 3']],
])('%s is shown as plain text', async (codec, data, lines) => {
  const cluster = element(0x1f43b675, element(0xe7, uint(0)), element(0xa0, block(TRACK, 0, text(data)), element(0x9b, uint(1000))));
  expect(await read(fileWith(element, 1_000_000, subtitleTrack(codec, 'none'), [cluster]))).toEqual([{ start: 0, end: 1, lines }]);
});

test('drawings are left out, and picture subtitles and other files have no text tracks', async () => {
  const drawing = element(0x1f43b675, element(0xa0, block(TRACK, 0, text('1,0,A,,0,0,0,,{\\p1}m 0 0 l 9 9')), element(0x9b, uint(9))));
  expect(await read(fileWith(element, 1_000_000, subtitleTrack('S_TEXT/ASS', 'none'), [drawing]))).toEqual([]);
  expect(await subtitlesInside(fileWith(element, 1_000_000, subtitleTrack('S_HDMV/PGS', 'none'), []))).toEqual([]);
  expect(await subtitlesInside(new Blob([new Uint8Array(100)]))).toEqual([]);
});
