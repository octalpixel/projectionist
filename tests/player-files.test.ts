import * as fc from 'fast-check';
import { expect, test } from 'vitest';
import { subtitlesFor, subtitlesIn, videosIn } from '../src/player/files';

const file = (name: string): File => new File([], name);
const namesOf = (files: File[]): string[] => files.map(({ name }) => name);
const word = fc.stringMatching(/^[A-Za-z][A-Za-z0-9 .]{0,12}[A-Za-z0-9]$/);

test('episodes are in number order, whatever the order they were added in', () => {
  const episodes = fc.uniqueArray(fc.integer({ min: 0, max: 2000 }), { minLength: 1, maxLength: 20 });
  fc.assert(
    fc.property(word, episodes, (show, numbers) => {
      const sorted = numbers.toSorted((left, right) => left - right).map((number) => `${show} - ${number}.mkv`);
      expect(namesOf(videosIn(numbers.map((number) => file(`${show} - ${number}.mkv`))))).toEqual(sorted);
    }),
  );
});

test('only videos and subtitle files are taken from a folder', () => {
  const files = ['a.MKV', 'b.mp4', 'c.webm', 'c.srt', 'notes.txt', 'mkv', 'poster.jpg', 'd.mkv.part', 'c.srt.bak', '.DS_Store'].map(file);
  expect(namesOf(videosIn(files))).toEqual(['a.MKV', 'b.mp4', 'c.webm']);
  expect(namesOf(subtitlesIn(files))).toEqual(['c.srt']);
  expect(namesOf(videosIn([new File([], 'recording', { type: 'video/mp4' })]))).toEqual(['recording']);
});

test('subtitles belong to the video with the same name, and the exact name comes first', () => {
  fc.assert(
    fc.property(word, fc.constantFrom('.mkv', '.mp4', '.WEBM'), (title, extension) => {
      const video = file(`${title}${extension}`);
      const exact = file(`${title.toUpperCase()}.srt`);
      const english = file(`${title}.en.srt`);
      const other = file(`${title}2.srt`);
      expect(subtitlesFor(video, [other, english, exact])).toBe(exact);
      expect(subtitlesFor(video, [other, english])).toBe(english);
      expect(subtitlesFor(video, [other])).toBeUndefined();
    }),
  );
});
