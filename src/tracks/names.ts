type Named = { language: string; label: string };

function languageName(language: string): string {
  if (language === '') return '';
  try {
    return new Intl.DisplayNames([navigator.language], { type: 'language' }).of(language) ?? '';
  } catch (error) {
    if (error instanceof RangeError) return language;
    throw error;
  }
}

const numberRepeats = (names: string[]): string[] =>
  names.map((name, index) => {
    if (names.indexOf(name) === names.lastIndexOf(name)) return name;
    return `${name} ${names.slice(0, index + 1).filter((other) => other === name).length}`;
  });

export const labelsOf = (tracks: Named[]): string[] =>
  numberRepeats(tracks.map(({ label, language }, index) => label || languageName(language) || `Track ${index + 1}`));

export function nameTracks<Track extends Named>(tracks: Track[]): Track[] {
  const titlesDiffer = new Set(tracks.map(({ label }) => label)).size > 1;
  return tracks.map((track) => {
    const parts = [languageName(track.language), titlesDiffer ? track.label : ''].filter(Boolean);
    return { ...track, label: [...new Set(parts)].join(' · ') };
  });
}
