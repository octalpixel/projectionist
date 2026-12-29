import { expect, speedOf, test } from './toolkit';

test('the popup shows and changes the speed', async ({ context, sites, openPopup, play }) => {
  const page = await context.newPage();
  await page.goto(sites.url('single.html'));
  await play(page);
  const popup = await openPopup(page);
  const readout = popup.getByLabel('Current speed');
  await expect(popup.getByRole('heading', { level: 1 })).toHaveText('127.0.0.1');
  await expect(readout).toHaveText('1×');
  await popup.getByRole('button', { name: 'Faster' }).click();
  await expect(readout).toHaveText('1.1×');
  await popup.getByRole('button', { name: '1.8×' }).click();
  await expect(popup.getByRole('button', { name: '1.8×' })).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => speedOf(page)).toBe(1.8);
  await popup.getByRole('slider', { name: 'Speed' }).fill('2.5');
  await expect(readout).toHaveText('2.5×');
  await expect.poll(() => speedOf(page)).toBe(2.5);
});

test('a site can be turned off and on', async ({ context, sites, openPopup, play }) => {
  const page = await context.newPage();
  await page.goto(sites.url('single.html'));
  await play(page);
  await page.keyboard.press('g');
  await expect.poll(() => speedOf(page)).toBe(1.8);

  const popup = await openPopup(page);
  await popup.getByRole('switch', { name: 'Use on this site' }).click();
  await expect(popup.getByText('Off for this site.')).toBeVisible();
  await expect(popup.getByLabel('Current speed')).toBeHidden();
  await expect.poll(() => speedOf(page)).toBe(1);

  await page.reload();
  await play(page);
  await page.keyboard.press('d');
  expect(await speedOf(page)).toBe(1);

  const reopened = await openPopup(page);
  await expect(reopened.getByRole('switch', { name: 'Use on this site' })).not.toBeChecked();
  await reopened.getByRole('switch', { name: 'Use on this site' }).click();
  await expect(reopened.getByLabel('Current speed')).toHaveText('1.8×');
  expect(await speedOf(page)).toBe(1.8);
});

test('the popup explains pages that Chrome protects', async ({ context, openPopup }) => {
  const page = await context.newPage();
  await page.goto('chrome://version');
  const popup = await openPopup(page);
  await expect(popup.getByText('Chrome does not allow extensions on this page.')).toBeVisible();
  await expect(popup.getByRole('switch')).toBeHidden();
});
