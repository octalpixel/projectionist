import { listen } from '../shared/natives';
import type { PrefsStore } from '../shared/prefs';
import type { SoundLevel, SoundRoute } from '../shared/protocol';
import { createSoundGraph, type SoundGraph } from './graph';
import { NEUTRAL, isNeutral, levelOf } from './level';

type PageSound = {
  attach(media: HTMLMediaElement): void;
  prefsChanged(all: Iterable<HTMLMediaElement>): void;
  capturedChanged(captured: boolean, all: Iterable<HTMLMediaElement>): void;
  routeOf(media: HTMLMediaElement): SoundRoute;
};

const isLoaded = (media: HTMLMediaElement): boolean => media.readyState >= HTMLMediaElement.HAVE_METADATA;

const allowsReading = (media: HTMLMediaElement): boolean => {
  try {
    for (const track of media.captureStream().getTracks()) track.stop();
    return true;
  } catch {
    return false;
  }
};

export function createPageSound(prefs: PrefsStore): PageSound {
  const graphs = new WeakMap<HTMLMediaElement, SoundGraph>();
  const ownedByPage = new WeakSet<HTMLMediaElement>();
  const readable = new WeakMap<HTMLMediaElement, { source: string; allowed: boolean }>();
  const waiting = new Set<HTMLMediaElement>();
  let context: AudioContext | undefined;
  let captured = false;

  const level = (): SoundLevel => (captured ? NEUTRAL : levelOf(prefs.current()));

  const isReadable = (media: HTMLMediaElement): boolean => {
    const source = media.currentSrc;
    if (media.srcObject || !/^(https?|file):/.test(source)) return true;
    const known = readable.get(media);
    if (known?.source === source) return known.allowed;
    const allowed = allowsReading(media);
    readable.set(media, { source, allowed });
    return allowed;
  };

  const openContext = (): AudioContext => {
    const opened = new AudioContext();
    const resume = (event: Event): void => {
      if (event.isTrusted) void opened.resume();
    };
    listen(window, 'pointerdown', resume);
    listen(window, 'keydown', resume);
    opened.addEventListener('statechange', () => {
      const all = [...waiting];
      waiting.clear();
      for (const media of all) apply(media);
    });
    return opened;
  };

  const apply = (media: HTMLMediaElement): void => {
    const graph = graphs.get(media);
    if (graph) return graph.apply(level());
    if (isNeutral(level()) || ownedByPage.has(media) || !isLoaded(media) || !isReadable(media)) return;
    context ??= openContext();
    if (context.state !== 'running') return void waiting.add(media);
    try {
      const created = createSoundGraph(context, context.createMediaElementSource(media));
      created.apply(level());
      graphs.set(media, created);
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'InvalidStateError')) throw error;
      ownedByPage.add(media);
    }
  };

  const applyAll = (all: Iterable<HTMLMediaElement>): void => {
    for (const media of all) apply(media);
  };

  return {
    attach(media) {
      listen(media, 'loadedmetadata', () => apply(media));
      apply(media);
    },
    prefsChanged: applyAll,
    capturedChanged(next, all) {
      captured = next;
      applyAll(all);
    },
    routeOf(media) {
      if (graphs.has(media)) return isLoaded(media) && !isReadable(media) ? 'silent' : 'page';
      if (isNeutral(level()) || !isLoaded(media)) return 'page';
      return ownedByPage.has(media) || !isReadable(media) ? 'tab' : 'waiting';
    },
  };
}
