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
import { listenTo } from '../shared/runtime';

const tell = <Reply = void>(message: ToBackground): Promise<Reply> =>
  chrome.runtime.sendMessage<ToBackground, Reply>(message);

export function startRelay(): void {
  const pending = new Map<number, (snapshot: Snapshot | null) => void>();
  let nextId = 0;
  let active = false;
  let saved: Promise<void> = Promise.resolve();

  const enter = (): Promise<FrameWelcome> => tell({ to: 'background', type: 'frame.ready' });
  let welcomed = enter();

  const page = openChannel<ToPage, FromPage>(FromPageSchema, (message) => {
    switch (message.type) {
      case 'active':
        active = message.active;
        return void welcomed.then(() => tell({ to: 'background', type: 'frame.active', active }));
      case 'save':
        saved = tell({ to: 'background', type: 'frame.save', patch: message.patch });
        return;
      case 'forward':
        return void tell({ to: 'background', type: 'frame.forward', command: message.command });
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

  const applyWelcome = async (): Promise<void> => {
    const { prefs, focusedFrameId, captured } = await welcomed;
    page.send({ type: 'prefs', prefs });
    page.send({ type: 'captured', captured });
    await sendFocus(focusedFrameId);
  };

  const restore = async (): Promise<void> => {
    welcomed = enter();
    await applyWelcome();
    if (active) await tell({ to: 'background', type: 'frame.active', active });
  };

  void applyWelcome();

  listenTo('frame', ToFrameSchema, (message, _sender, respond) => {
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
    if (event.persisted) void restore();
  });
}
