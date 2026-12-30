export type Cue = { start: number; end: number; lines: string[] };

const withoutTags = (line: string): string => line.replace(/<[^>]*>|\{\\[^}]*\}/g, '').trim();

export const cueLines = (text: string): string[] =>
  text
    .split(/\r\n?|\n/)
    .map(withoutTags)
    .filter((line) => line !== '');
