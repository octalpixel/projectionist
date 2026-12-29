import { listenKeys } from '../keys';
import { showBadge } from '../overlay';
import { seekBy } from '../playback/seek';
import { acceptChannel, type Channel } from '../shared/channel';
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
import { createTracks } from '../tracks';
import { trackMedia } from '../video';

const formatSkip = (seconds: number): string => `${seconds < 0 ? '−' : '+'}${Math.abs(seconds)} s`;

export function startPage(): void {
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
  const tracker = trackMedia({
    found: (media) => {
      speed.attach(media);
      sound.attach(media);
      tracks.attach(media);
    },
    activeChanged: (media) => relay?.send({ type: 'active', active: media !== null }),
  });

  const execute = (media: HTMLMediaElement, command: Exclude<Command, { type: 'track.select' }>): string | null => {
    switch (command.type) {
      case 'speed.step':
        speed.step(media, command.direction);
        return formatSpeed(media.playbackRate);
      case 'speed.set':
        speed.set(media, command.speed);
        return formatSpeed(media.playbackRate);
      case 'speed.toggleFast':
        speed.toggleFast(media);
        return formatSpeed(media.playbackRate);
      case 'speed.reset':
        speed.reset(media);
        return formatSpeed(media.playbackRate);
      case 'seek':
        return seekBy(media, command.seconds) ? formatSkip(command.seconds) : null;
    }
  };

  async function run(command: Command | null): Promise<Snapshot | null> {
    const media = tracker.active();
    if (!media) return null;
    let trackError = false;
    if (command && prefs.enabled) {
      if (command.type === 'track.select') {
        trackError = !(await tracks.select(media, command.id));
      } else {
        const badge = execute(media, command);
        if (badge) showBadge(media, badge);
      }
    }
    return {
      speed: media.playbackRate,
      soundRoute: sound.routeOf(media),
      tracks: tracks.read(media),
      trackError,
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
}
