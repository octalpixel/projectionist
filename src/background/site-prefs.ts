import * as v from 'valibot';
import { DEFAULT_PREFS, PrefsSchema, type Prefs, type PrefsPatch } from '../shared/prefs';

const keyFor = (site: string) => `site:${site}`;

let writes: Promise<unknown> = Promise.resolve();

export async function readPrefs(site: string): Promise<Prefs> {
  const key = keyFor(site);
  const stored = (await chrome.storage.local.get(key))[key];
  return stored === undefined ? DEFAULT_PREFS : v.parse(PrefsSchema, stored);
}

export function savePrefs(site: string, patch: PrefsPatch): Promise<Prefs> {
  const write = writes.then(async () => {
    const prefs = { ...(await readPrefs(site)), ...patch };
    await chrome.storage.local.set({ [keyFor(site)]: prefs });
    return prefs;
  });
  writes = write.catch(() => undefined);
  return write;
}
