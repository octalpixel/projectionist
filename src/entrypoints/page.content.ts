import { defineContentScript } from 'wxt/utils/define-content-script';
import { acceptChannel, type Channel } from '../shared/channel';
import { ToPageSchema, type FromPage, type ToPage } from '../shared/protocol';

export default defineContentScript({
  matches: ['<all_urls>'],
  allFrames: true,
  matchOriginAsFallback: true,
  runAt: 'document_start',
  world: 'MAIN',
  main() {
    let relay: Channel<FromPage> | undefined;
    acceptChannel<FromPage, ToPage>(
      ToPageSchema,
      (message) => {
        if (message.type === 'run') relay?.send({ type: 'ran', id: message.id, snapshot: { speed: 1 } });
      },
      (channel) => {
        relay = channel;
        channel.send({ type: 'active', active: true });
      },
    );
  },
});
