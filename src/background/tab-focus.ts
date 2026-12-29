const keyFor = (tabId: number) => `focus:${tabId}`;

export async function focusedFrame(tabId: number): Promise<number | null> {
  const key = keyFor(tabId);
  const stored = (await chrome.storage.session.get(key))[key];
  return typeof stored === 'number' ? stored : null;
}

export async function setFocusedFrame(tabId: number, frameId: number | null): Promise<void> {
  if (frameId === null) await chrome.storage.session.remove(keyFor(tabId));
  else await chrome.storage.session.set({ [keyFor(tabId)]: frameId });
}
