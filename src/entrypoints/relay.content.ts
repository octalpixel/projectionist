import { defineContentScript } from 'wxt/utils/define-content-script';
import { startRelay } from '../relay/relay';

export default defineContentScript({
  matches: ['<all_urls>'],
  allFrames: true,
  matchOriginAsFallback: true,
  runAt: 'document_start',
  main: startRelay,
});
