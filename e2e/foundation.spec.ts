import { expect, test } from './toolkit';

test('the toolbar popup opens', async ({ background }) => {
  const contexts = await background.evaluate(async () => {
    await chrome.action.openPopup();
    return (await chrome.runtime.getContexts({ contextTypes: ['POPUP'] })).length;
  });
  expect(contexts).toBe(1);
});

test('the popup reaches the frame with the active video', async ({ context, sites, openPopup }) => {
  const page = await context.newPage();
  await page.goto(sites.url('single.html'));
  const popup = await openPopup(page);
  const view = () =>
    popup.evaluate(async () => {
      const [tab] = await chrome.tabs.query({});
      return chrome.runtime.sendMessage({ type: 'popup.open', tabId: tab?.id });
    });
  await expect.poll(view).toEqual({
    site: '127.0.0.1',
    prefs: { enabled: true, speed: null },
    snapshot: { speed: 1 },
  });
});
