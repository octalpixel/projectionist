import { defineContentScript } from 'wxt/utils/define-content-script';
import { startPage } from '../page';

export default defineContentScript({
  matches: ['<all_urls>'],
  allFrames: true,
  matchOriginAsFallback: true,
  runAt: 'document_start',
  world: 'MAIN',
  main: () => void startPage(),
});
