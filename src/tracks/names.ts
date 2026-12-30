export function languageName(language: string): string {
  if (language === '') return '';
  try {
    return new Intl.DisplayNames([navigator.language], { type: 'language' }).of(language) ?? '';
  } catch (error) {
    if (error instanceof RangeError) return language;
    throw error;
  }
}

export const numberRepeats = (names: string[]): string[] =>
  names.map((name, index) => {
    if (names.indexOf(name) === names.lastIndexOf(name)) return name;
    return `${name} ${names.slice(0, index + 1).filter((other) => other === name).length}`;
  });
