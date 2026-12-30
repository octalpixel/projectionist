import * as fc from 'fast-check';
import { expect, test } from 'vitest';
import type { AudioChoice } from '../src/shared/prefs';
import type { Track, TrackList } from '../src/shared/protocol';
import { chooseTrack } from '../src/tracks/choose';

const languages = ['en', 'en-US', 'pt', 'pt-BR', 'es', 'hi', 'ar', 'ta', 'zh-Hans'];
const kinds: Track['kind'][] = ['original', 'dub', 'auto-dub', 'unknown'];

const track = fc.record({
  id: fc.uuid(),
  language: fc.constantFrom(...languages),
  label: fc.constantFrom('English', 'Portuguese', 'Spanish', 'Hindi', 'Arabic', 'Tamil'),
  kind: fc.constantFrom(...kinds),
});

const listOf = (tracks: Track[], currentId: string): TrackList => ({ tracks, currentId });

const uniqueTracks = fc.uniqueArray(track, { minLength: 1, maxLength: 12, selector: (item) => item.id });

const choice: fc.Arbitrary<AudioChoice> = fc.oneof(
  fc.constant<AudioChoice>({ type: 'original' }),
  fc.constantFrom(...languages).map((language) => ({ type: 'language' as const, language, name: language })),
);

test('a chosen track is in the list and is never the current track', async () => {
  await fc.assert(
    fc.property(uniqueTracks, choice, (tracks, picked) => {
      const currentId = tracks[0]?.id ?? '';
      const chosen = chooseTrack(listOf(tracks, currentId), picked);
      if (chosen === null) return;
      expect(tracks.some((item) => item.id === chosen.id)).toBe(true);
      expect(chosen.id).not.toBe(currentId);
    }),
  );
});

test('a language choice finds the language or a regional form of it, and nothing else', () => {
  fc.assert(
    fc.property(uniqueTracks, fc.constantFrom(...languages), (tracks, language) => {
      const [base] = language.split('-');
      const related = tracks.filter((item) => item.language.split('-')[0] === base).map((item) => item.language);
      const chosen = chooseTrack(listOf(tracks, 'none'), { type: 'language', language, name: language });
      if (related.length === 0) expect(chosen).toBeNull();
      else expect(related.includes(language) ? [language] : related).toContain(chosen?.language);
    }),
  );
});

test('a language choice never returns an auto-dub when a human track in that language exists', async () => {
  await fc.assert(
    fc.property(uniqueTracks, fc.constantFrom(...languages), (tracks, language) => {
      const chosen = chooseTrack(listOf(tracks, 'none'), { type: 'language', language, name: language });
      if (!chosen || chosen.kind !== 'auto-dub') return;
      const human = tracks.some((item) => item.kind !== 'auto-dub' && item.language === chosen.language);
      expect(human).toBe(false);
    }),
  );
});

test('an original choice never returns a dub', async () => {
  await fc.assert(
    fc.property(uniqueTracks, (tracks) => {
      const chosen = chooseTrack(listOf(tracks, 'none'), { type: 'original' });
      if (chosen === null) return;
      expect(chosen.kind).toBe('original');
    }),
  );
});

test('exact language wins over a base-language match, and a human track wins over an auto-dub', () => {
  const tracks: Track[] = [
    { id: 'orig', language: 'en', label: 'English', kind: 'original' },
    { id: 'pt', language: 'pt', label: 'Portuguese', kind: 'dub' },
    { id: 'br-auto', language: 'pt-BR', label: 'Portuguese (Brazil)', kind: 'auto-dub' },
    { id: 'br', language: 'pt-BR', label: 'Portuguese (Brazil)', kind: 'dub' },
  ];
  expect(chooseTrack(listOf(tracks, 'orig'), { type: 'language', language: 'pt-BR', name: 'Portuguese (Brazil)' })?.id).toBe('br');
  expect(chooseTrack(listOf(tracks, 'orig'), { type: 'language', language: 'pt', name: 'Portuguese' })?.id).toBe('pt');
  expect(chooseTrack(listOf(tracks, 'br'), { type: 'original' })?.id).toBe('orig');
  expect(chooseTrack(listOf(tracks, 'orig'), { type: 'original' })).toBeNull();
});
