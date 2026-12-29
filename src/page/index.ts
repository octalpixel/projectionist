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
import { createSpeedControl, formatSpeed } from '../speed';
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
  const tracker = trackMedia({
    found: (media) => speed.attach(media),
    activeChanged: (media) => relay?.send({ type: 'active', active: media !== null }),
  });

  const execute = (media: HTMLMediaElement, command: Command): string | null => {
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

  function run(command: Command | null): Snapshot | null {
    const media = tracker.active();
    if (!media) return null;
    const badge = command && prefs.enabled ? execute(media, command) : null;
    if (badge) showBadge(media, badge);
    return { speed: media.playbackRate };
  }

  acceptChannel<FromPage, ToPage>(
    ToPageSchema,
    (message) => {
      switch (message.type) {
        case 'prefs':
          prefs = message.prefs;
          return speed.prefsChanged(tracker.all());
        case 'focus':
          focus = message.focus;
          return;
        case 'run':
          relay?.send({ type: 'ran', id: message.id, snapshot: run(message.command) });
      }
    },
    (channel) => {
      relay = channel;
    },
  );
}
