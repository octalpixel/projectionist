import { listenKeys } from '../keys';
import { showBadge } from '../overlay';
import { createPicture } from '../picture';
import {
  createLoops,
  isInPictureInPicture,
  saveScreenshot,
  seekBy,
  stepFrame,
  togglePictureInPicture,
} from '../playback';
import { acceptChannel, type Channel } from '../shared/channel';
import type { Outcome } from '../shared/outcome';
import { DEFAULT_PREFS, type Prefs, type PrefsStore } from '../shared/prefs';
import {
  ToPageSchema,
  type Command,
  type Focus,
  type FromPage,
  type Snapshot,
  type ToPage,
} from '../shared/protocol';
import { createPageSound } from '../sound';
import { createSpeedControl, formatSpeed } from '../speed';
import { createSubtitles } from '../subtitles';
import { createTracks } from '../tracks';
import { trackMedia } from '../video';

const formatSkip = (seconds: number): string => `${seconds < 0 ? '−' : '+'}${Math.abs(seconds)} s`;

type PageControl = { run(command: Command | null): Promise<Snapshot | null>; prefs: PrefsStore };

export function startPage(): PageControl {
  let prefs: Prefs = { ...DEFAULT_PREFS, enabled: false };
  let focus: Focus = 'none';
  let relay: Channel<FromPage> | undefined;

  const store: PrefsStore = {
    current: () => prefs,
    save(patch) {
      prefs = { ...prefs, ...patch };
      relay?.send({ type: 'save', patch });
    },
  };

  listenKeys({
    focus: () => (prefs.enabled ? focus : 'none'),
    run: (command) => void run(command),
    forward: (command) => relay?.send({ type: 'forward', command }),
  });

  const speed = createSpeedControl(store);
  const sound = createPageSound(store);
  const tracks = createTracks(store);
  const loops = createLoops(() => prefs.enabled);
  const picture = createPicture(store);
  const subtitles = createSubtitles(store);
  const tracker = trackMedia({
    found: (media) => {
      speed.attach(media);
      sound.attach(media);
      tracks.attach(media);
      loops.attach(media);
      picture.attach(media);
      subtitles.attach(media);
    },
    activeChanged: (media) => relay?.send({ type: 'active', active: media !== null }),
  });

  const execute = async (media: HTMLMediaElement, command: Command): Promise<Outcome> => {
    switch (command.type) {
      case 'speed.step':
        speed.step(media, command.direction);
        return { badge: formatSpeed(media.playbackRate) };
      case 'speed.set':
        speed.set(media, command.speed);
        return { badge: formatSpeed(media.playbackRate) };
      case 'speed.toggleFast':
        speed.toggleFast(media);
        return { badge: formatSpeed(media.playbackRate) };
      case 'speed.reset':
        speed.reset(media);
        return { badge: formatSpeed(media.playbackRate) };
      case 'seek':
        return seekBy(media, command.seconds) ? { badge: formatSkip(command.seconds) } : null;
      case 'track.select':
        return (await tracks.select(media, command.id)) ? null : { error: 'The site did not switch the audio.' };
      case 'pip.toggle':
        return togglePictureInPicture(media);
      case 'loop.mark':
        return loops.mark(media);
      case 'frame.step':
        return stepFrame(media, command.direction);
      case 'screenshot':
        return saveScreenshot(media);
      case 'picture.set':
        picture.set(media, command.picture);
        return null;
      case 'picture.fill':
        picture.fill(media);
        return null;
      case 'subtitles.load':
        return subtitles.load(media, command.name, command.text);
      case 'subtitles.select':
        return subtitles.select(media, command.id);
      case 'subtitles.shift':
        return subtitles.shift(media, command.seconds);
      case 'subtitles.clear':
        subtitles.remove(media);
        return null;
    }
  };

  async function run(command: Command | null): Promise<Snapshot | null> {
    const media = tracker.active();
    if (!media) return null;
    const outcome = command && prefs.enabled ? await execute(media, command) : null;
    const error = outcome && 'error' in outcome ? outcome.error : null;
    if (outcome) showBadge(media, 'error' in outcome ? outcome.error : outcome.badge);
    return {
      speed: media.playbackRate,
      soundRoute: sound.routeOf(media),
      tracks: tracks.read(media),
      playback: {
        video: media instanceof HTMLVideoElement && media.videoWidth > 0,
        pip: isInPictureInPicture(media),
        loop: loops.read(media),
      },
      picture: picture.read(media),
      subtitles: subtitles.read(media),
      error,
    };
  }

  acceptChannel<FromPage, ToPage>(
    ToPageSchema,
    (message) => {
      switch (message.type) {
        case 'prefs':
          prefs = message.prefs;
          speed.prefsChanged(tracker.all());
          sound.prefsChanged(tracker.all());
          tracks.prefsChanged(tracker.all());
          picture.prefsChanged(tracker.all());
          return;
        case 'focus':
          focus = message.focus;
          return;
        case 'captured':
          return sound.capturedChanged(message.captured, tracker.all());
        case 'run':
          void run(message.command).then((snapshot) => {
            relay?.send({ type: 'ran', id: message.id, snapshot });
          });
      }
    },
    (channel) => {
      relay = channel;
    },
  );

  return { run, prefs: store };
}
