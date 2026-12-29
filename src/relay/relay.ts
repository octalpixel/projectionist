import * as v from 'valibot';
import { openChannel } from '../shared/channel';
import {
  FromPageSchema,
  ToFrameSchema,
  type FrameWelcome,
  type FromPage,
  type Snapshot,
  type ToBackground,
  type ToPage,
} from '../shared/protocol';

const tell = <Reply = void>(message: ToBackground): Promise<Reply> =>
  chrome.runtime.sendMessage<ToBackground, Reply>(message);

export function startRelay(): void {
  const pending = new Map<number, (snapshot: Snapshot | null) => void>();
  let nextId = 0;
  let active = false;
  let saved: Promise<void> = Promise.resolve();

  const welcomed = tell<FrameWelcome>({ type: 'frame.ready' });

  const page = openChannel<ToPage, FromPage>(FromPageSchema, (message) => {
    switch (message.type) {
      case 'active':
        active = message.active;
        return void welcomed.then(() => tell({ type: 'frame.active', active }));
      case 'save':
        saved = tell({ type: 'frame.save', patch: message.patch });
        return;
      case 'forward':
        return void tell({ type: 'frame.forward', command: message.command });
      case 'ran':
        void saved.finally(() => {
          pending.get(message.id)?.(message.snapshot);
          pending.delete(message.id);
        });
    }
  });

  const sendFocus = async (focusedFrameId: number | null): Promise<void> => {
    const { frameId } = await welcomed;
    const focus = focusedFrameId === null ? 'none' : focusedFrameId === frameId ? 'here' : 'elsewhere';
    page.send({ type: 'focus', focus });
  };

  void welcomed.then(({ prefs, focusedFrameId, captured }) => {
    page.send({ type: 'prefs', prefs });
    page.send({ type: 'captured', captured });
    return sendFocus(focusedFrameId);
  });

  chrome.runtime.onMessage.addListener((input: unknown, _sender, respond) => {
    const message = v.parse(ToFrameSchema, input);
    switch (message.type) {
      case 'frame.prefs':
        page.send({ type: 'prefs', prefs: message.prefs });
        return false;
      case 'frame.focus':
        void sendFocus(message.frameId);
        return false;
      case 'frame.captured':
        page.send({ type: 'captured', captured: message.captured });
        return false;
      case 'frame.run': {
        const id = nextId++;
        pending.set(id, respond);
        page.send({ type: 'run', id, command: message.command });
        return true;
      }
    }
  });

  window.addEventListener('pageshow', (event) => {
    if (event.persisted) void tell({ type: 'frame.active', active });
  });
}
