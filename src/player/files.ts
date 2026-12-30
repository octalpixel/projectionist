const VIDEO = /\.(mp4|m4v|mkv|webm|mov|ogv)$/i;
const SUBTITLES = /\.srt$/i;

const inNaturalOrder = (files: File[]): File[] =>
  files.toSorted((left, right) => left.name.localeCompare(right.name, undefined, { numeric: true }));

export const videosIn = (files: File[]): File[] =>
  inNaturalOrder(files.filter(({ name, type }) => type.startsWith('video/') || VIDEO.test(name)));

export const subtitlesIn = (files: File[]): File[] => inNaturalOrder(files.filter(({ name }) => SUBTITLES.test(name)));

const titleOf = ({ name }: File): string => name.replace(/\.[^.]*$/, '').toLowerCase();

export function subtitlesFor(video: File, subtitles: File[]): File | undefined {
  const title = titleOf(video);
  return (
    subtitles.find((file) => titleOf(file) === title) ?? subtitles.find((file) => titleOf(file).startsWith(`${title}.`))
  );
}

async function filesInside(handle: FileSystemHandle | null): Promise<File[]> {
  if (handle instanceof FileSystemFileHandle) return [await handle.getFile()];
  if (!(handle instanceof FileSystemDirectoryHandle)) return [];
  const files: File[] = [];
  for await (const child of handle.values()) files.push(...(await filesInside(child)));
  return files;
}

export async function droppedFiles({ items }: DataTransfer): Promise<File[]> {
  const handles = [...items].filter(({ kind }) => kind === 'file').map((item) => item.getAsFileSystemHandle());
  return (await Promise.all((await Promise.all(handles)).map(filesInside))).flat();
}
