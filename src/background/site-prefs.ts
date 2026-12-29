import * as v from 'valibot';
import { DEFAULT_PREFS, PrefsPatchSchema, type Prefs, type PrefsPatch } from '../shared/prefs';

const keyFor = (site: string) => `site:${site}`;

let queue: Promise<unknown> = Promise.resolve();

function inOrder<Result>(task: () => Promise<Result>): Promise<Result> {
  const result = queue.then(task);
  queue = result.catch(() => undefined);
  return result;
}

async function readChoices(site: string): Promise<PrefsPatch> {
  const key = keyFor(site);
  const stored = (await chrome.storage.local.get(key))[key];
  return v.parse(PrefsPatchSchema, stored ?? {});
}

export function readPrefs(site: string): Promise<Prefs> {
  return inOrder(async () => ({ ...DEFAULT_PREFS, ...(await readChoices(site)) }));
}

export function savePrefs(site: string, patch: PrefsPatch): Promise<Prefs> {
  return inOrder(async () => {
    const choices = { ...(await readChoices(site)), ...patch };
    await chrome.storage.local.set({ [keyFor(site)]: choices });
    return { ...DEFAULT_PREFS, ...choices };
  });
}
