import { expect, test } from './toolkit';

test('the toolbar popup opens', async ({ background }) => {
  const popups = await background.evaluate(async () => {
    await chrome.action.openPopup();
    return (await chrome.runtime.getContexts({ contextTypes: ['POPUP'] })).length;
  });
  expect(popups).toBe(1);
});
