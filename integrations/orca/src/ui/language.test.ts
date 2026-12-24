import type { JsonValue } from 'orca';
import { afterEach, assert, beforeEach, test } from 'orca/testing';
import { setLocale, t } from './i18n';
import { speaker } from './language';

const settle = () => new Promise((resolve) => setTimeout(resolve));
const page = { lang: '' };

beforeEach(() => Object.assign(globalThis, { document: { documentElement: page } }));
afterEach(() => {
  Reflect.deleteProperty(globalThis, 'document');
  setLocale('en');
});

test("speaks Orca's language until someone picks the other one, here or in another page", async () => {
  const kept = new Map<string, JsonValue>();
  const listeners: ((change: { key: string }) => void)[] = [];
  const storage = {
    get: async (key: string) => kept.get(key) ?? null,
    set: async (key: string, value: JsonValue) => {
      kept.set(key, value);
      listeners.forEach((listener) => listener({ key }));
    },
    onDidChange: (listener: (change: { key: string }) => void) => {
      listeners.push(listener);
      return { dispose() {} };
    },
  };
  let drawn = 0;
  const panel = speaker(storage, 'en-US', () => (drawn += 1));
  await settle();
  assert.equal(drawn, 1);
  assert.equal(t('section.branches'), 'Branches');
  assert.equal(kept.get('locale'), 'en-US');

  await panel.choose('es');
  await settle();
  assert.equal(t('section.branches'), 'Ramas');
  assert.deepEqual([kept.get('locale'), page.lang], ['es', 'es']);

  const before = drawn;
  await storage.set('language', 'en');
  await settle();
  assert.ok(drawn > before);
  assert.equal(t('section.branches'), 'Branches');
});
