import type { ToFrame } from '../shared/protocol';

export const siteOf = (address: string | undefined): string => {
  const url = new URL(address ?? 'about:blank');
  if (url.protocol === 'chrome-extension:') return 'player:';
  return url.hostname || url.protocol;
};

export const siteOfTab = async (tabId: number): Promise<string> => siteOf((await chrome.tabs.get(tabId)).url);

export const broadcast = async (tabId: number, message: ToFrame): Promise<void> => {
  await chrome.tabs.sendMessage(tabId, message).catch(() => undefined);
};
