import { cueLines, type Cue } from './cue';
import type { SubtitleTrack } from './tracks';

const HEADER = 0x1a45dfa3;
const SEGMENT = 0x18538067;
const INFO = 0x1549a966;
const TIMESTAMP_SCALE = 0x2ad7b1;
const TRACKS = 0x1654ae6b;
const TRACK_ENTRY = 0xae;
const TRACK_NUMBER = 0xd7;
const TRACK_NAME = 0x536e;
const LANGUAGE = 0x22b59c;
const LANGUAGE_TAG = 0x22b59d;
const CODEC = 0x86;
const ENCODINGS = 0x6d80;
const ENCODING = 0x6240;
const ENCRYPTION = 0x5035;
const COMPRESSION = 0x5034;
const COMPRESSION_METHOD = 0x4254;
const COMPRESSION_SETTINGS = 0x4255;
const CLUSTER = 0x1f43b675;
const CLUSTER_TIME = 0xe7;
const BLOCK_GROUP = 0xa0;
const BLOCK = 0xa1;
const BLOCK_DURATION = 0x9b;

const OPENED = new Set([SEGMENT, INFO, TRACKS, TRACK_ENTRY, ENCODINGS, ENCODING, COMPRESSION, CLUSTER, BLOCK_GROUP]);
const FIELDS = new Set([
  TRACK_NUMBER,
  TRACK_NAME,
  LANGUAGE,
  LANGUAGE_TAG,
  CODEC,
  ENCRYPTION,
  COMPRESSION_METHOD,
  COMPRESSION_SETTINGS,
]);

const ZLIB = 0;
const REMOVED_START = 3;
const CHUNK_BYTES = 4 * 1024 * 1024;
const HEAD_BYTES = 8;
const LONGEST_START = 12 + HEAD_BYTES;

type Element = { id: number; start: number; size: number; head: Uint8Array };
type Unpack = (data: Uint8Array<ArrayBuffer>) => Promise<Uint8Array>;
type Fields = Map<number, Uint8Array<ArrayBuffer>>;

const numberOf = (bytes: Uint8Array): number => bytes.reduce((value, byte) => value * 256 + byte, 0);

const lengthOf = (byte: number): number => Math.clz32(byte) - 23;

function sizeAt(bytes: Uint8Array): { size: number; length: number } {
  const [first = 0] = bytes;
  const length = lengthOf(first);
  return { size: numberOf(Uint8Array.of(first & (0xff >> length), ...bytes.subarray(1, length))), length };
}

async function bytesOf(file: Blob, start: number, end: number): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await file.slice(start, end).arrayBuffer());
}

async function* elementsOf(file: Blob): AsyncGenerator<Element> {
  let chunk = new Uint8Array(0);
  let chunkStart = 0;
  let position = 0;
  while (position < file.size) {
    const chunkEnd = chunkStart + chunk.length;
    if (position + LONGEST_START > chunkEnd && chunkEnd < file.size) {
      chunk = await bytesOf(file, position, position + CHUNK_BYTES);
      chunkStart = position;
    }
    const bytes = chunk.subarray(position - chunkStart, position - chunkStart + LONGEST_START);
    const idLength = lengthOf(bytes[0] ?? 0);
    const { size, length } = sizeAt(bytes.subarray(idLength));
    if (idLength > 4 || length > 8) return;
    const id = numberOf(bytes.subarray(0, idLength));
    const start = position + idLength + length;
    const head = bytes.subarray(idLength + length, idLength + length + Math.min(size, HEAD_BYTES));
    const end = OPENED.has(id) ? start : start + size;
    if (end > file.size) return;
    yield { id, start, size, head };
    position = end;
  }
}

const plainText = (text: string): string => text;

const ENTITIES: Readonly<Record<string, string>> = { amp: '&', lt: '<', gt: '>', nbsp: ' ', lrm: '', rlm: '' };

const webVttText = (text: string): string =>
  text.replace(/<[^>]*>/g, '').replace(/&(\w+);/g, (entity, name: string) => ENTITIES[name] ?? entity);

const DRAWING = /\{[^}]*\\p[1-9]/;

const advancedText = (line: string): string => {
  const text = line.split(',').slice(8).join(',');
  if (DRAWING.test(text)) return '';
  return text
    .replace(/\{[^}]*\}/g, '')
    .replaceAll('\\N', '\n')
    .replace(/\\[nh]/g, ' ');
};

const TEXT_CODECS: Readonly<Record<string, (text: string) => string>> = {
  'S_TEXT/UTF8': plainText,
  'S_TEXT/ASCII': plainText,
  'S_TEXT/WEBVTT': webVttText,
  'S_TEXT/ASS': advancedText,
  'S_TEXT/SSA': advancedText,
};

async function inflate(data: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  const plain = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(plain).arrayBuffer());
}

function unpackerOf(fields: Fields): Unpack | null {
  if (fields.has(ENCRYPTION)) return null;
  const method = fields.get(COMPRESSION_METHOD);
  if (!method) return async (data) => data;
  const removed = fields.get(COMPRESSION_SETTINGS) ?? [];
  if (numberOf(method) === ZLIB) return inflate;
  return numberOf(method) === REMOVED_START ? async (data) => Uint8Array.of(...removed, ...data) : null;
}

export async function subtitlesInside(file: Blob): Promise<SubtitleTrack[]> {
  if (numberOf(await bytesOf(file, 0, 4)) !== HEADER) return [];
  const entries: Fields[] = [];
  let scale = 1_000_000;
  for await (const { id, start, size, head } of elementsOf(file)) {
    if (id === CLUSTER) break;
    if (id === TIMESTAMP_SCALE) scale = numberOf(head);
    if (id === TRACK_ENTRY) entries.push(new Map());
    if (id === COMPRESSION) entries.at(-1)?.set(COMPRESSION_METHOD, Uint8Array.of(ZLIB));
    if (FIELDS.has(id)) entries.at(-1)?.set(id, await bytesOf(file, start, start + size));
  }

  const textOf = (fields: Fields, id: number): string =>
    new TextDecoder().decode(fields.get(id)).replace(/\0+$/, '');

  async function* cuesOf(trackNumber: number, toText: (text: string) => string, unpack: Unpack): AsyncGenerator<Cue> {
    const seconds = (ticks: number): number => (ticks * scale) / 1_000_000_000;
    let clusterTime = 0;
    let block: Element | null = null;
    let duration: number | null = null;
    for await (const element of elementsOf(file)) {
      const { id, head } = element;
      if (id === CLUSTER_TIME) clusterTime = numberOf(head);
      if (id === BLOCK_GROUP) block = duration = null;
      if (id === BLOCK && sizeAt(head).size === trackNumber) block = element;
      if (id === BLOCK_DURATION) duration = numberOf(head);
      if (!block || duration === null) continue;
      const { start, size } = block;
      const { length } = sizeAt(block.head);
      const [high = 0, low = 0] = block.head.subarray(length);
      const time = clusterTime + (((high << 24) >> 16) | low);
      const data = await unpack(await bytesOf(file, start + length + 3, start + size));
      const lines = cueLines(toText(new TextDecoder().decode(data)));
      if (lines.length > 0) yield { start: seconds(time), end: seconds(time + duration), lines };
      block = duration = null;
    }
  }

  return entries.flatMap((fields) => {
    const toText = TEXT_CODECS[textOf(fields, CODEC)];
    const unpack = unpackerOf(fields);
    if (!toText || !unpack) return [];
    const language = textOf(fields, LANGUAGE_TAG) || textOf(fields, LANGUAGE) || 'eng';
    return {
      language: language === 'und' ? '' : language,
      label: textOf(fields, TRACK_NAME),
      cues: () => cuesOf(numberOf(fields.get(TRACK_NUMBER) ?? new Uint8Array()), toText, unpack),
    };
  });
}
