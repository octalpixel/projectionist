import type { startPage } from '../page';
import { publishSubtitles, readSubtitleFile } from '../subtitles';
import { publishPlayer } from '../tracks';
import { registerDecoders } from './decoders';
import { subtitlesFor, subtitlesIn, videosIn } from './files';
import { openFile, UnplayableFile } from './open-file';
import { positionOf, savePosition } from './positions';
import { openStream } from './stream';
import type { QueueItem } from './queue-panel';
import { createView } from './view';

const DAMAGED = 'This file is damaged.';

export function startPlayer({ run, prefs }: ReturnType<typeof startPage>): void {
  registerDecoders();
  let queue: QueueItem[] = [];
  let subtitles: File[] = [];
  let current: QueueItem | null = null;
  let playing = new AbortController();

  const { video, notify, render } = createView(
    {
      add(files) {
        const added = videosIn(files).map((file) => ({ file, problem: '' }));
        queue = [...queue, ...added];
        subtitles = [...subtitles, ...subtitlesIn(files)];
        const [first] = added;
        if (first && (!current || video.ended)) void play(first);
        else render(queue, current);
      },
      play: (item) => void play(item),
      move(item, to) {
        if (to < 0 || to >= queue.length) return;
        queue = queue.filter((other) => other !== item).toSpliced(to, 0, item);
        render(queue, current);
      },
      remove(item) {
        const next = neighbor(item, 1);
        queue = queue.filter((other) => other !== item);
        if (item === current) void play(next);
        else render(queue, current);
      },
      clear() {
        queue = [];
        subtitles = [];
        void play(null);
      },
      next: () => go(1),
    },
    run,
    prefs,
  );

  function neighbor(item: QueueItem, distance: -1 | 1): QueueItem | null {
    return queue[queue.indexOf(item) + distance] ?? null;
  }

  function go(distance: -1 | 1): void {
    const item = current && neighbor(current, distance);
    if (item) void play(item);
  }

  const remember = (): void => {
    if (current) savePosition(current.file, video);
  };

  const skip = (item: QueueItem, problem: string): void => {
    item.problem = problem;
    notify(`${item.file.name}: ${problem}`);
    void play(neighbor(item, 1));
  };

  const loadSubtitles = async (item: QueueItem, signal: AbortSignal): Promise<void> => {
    const file = subtitlesFor(item.file, subtitles);
    if (!file) return;
    const text = await readSubtitleFile(file);
    if (!signal.aborted) await run({ type: 'subtitles.load', name: file.name, text });
  };

  async function start(item: QueueItem, signal: AbortSignal): Promise<void> {
    const damaged = () => skip(item, DAMAGED);
    const media = await openFile(item.file);
    if (signal.aborted) return;
    video.addEventListener('play', () => void loadSubtitles(item, signal), { signal, once: true });
    video.addEventListener('error', damaged, { signal });
    const stream = await openStream(video, media, positionOf(item.file), damaged, signal);
    if (!stream) return;
    const tracks = () =>
      media.sounds.map(({ language, title }, index) => ({
        language,
        label: title,
        active: index === stream.currentSound(),
        choose: () => stream.chooseSound(index),
      }));
    publishPlayer(video, { videoKey: crypto.randomUUID(), tracks }, signal);
    publishSubtitles(video, media.subtitles, signal);
  }

  async function play(item: QueueItem | null): Promise<void> {
    remember();
    playing.abort();
    playing = new AbortController();
    const { signal } = playing;
    current = item;
    render(queue, current);
    video.removeAttribute('src');
    video.load();
    if (!item) return;
    item.problem = '';
    await start(item, signal).catch((error: unknown) => {
      if (!signal.aborted) skip(item, error instanceof UnplayableFile ? error.message : DAMAGED);
    });
  }

  video.addEventListener('ended', () => go(1));
  video.addEventListener('pause', remember);
  window.addEventListener('pagehide', remember);
  navigator.mediaSession.setActionHandler('nexttrack', () => go(1));
  navigator.mediaSession.setActionHandler('previoustrack', () => go(-1));
  render(queue, current);
}
