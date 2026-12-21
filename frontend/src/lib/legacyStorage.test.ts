import { beforeEach, describe, expect, it } from 'vitest';
import { migrateLegacyStorage } from './legacyStorage';

describe('migrateLegacyStorage', () => {
  beforeEach(() => localStorage.clear());

  it('moves Gumball Factory keys to their Radicle names', () => {
    localStorage.setItem('gumball-factory.theme', 'dark');
    localStorage.setItem('gumball-factory:celebrated:PA:m1', '1');
    localStorage.setItem('other', 'x');
    migrateLegacyStorage(localStorage);
    expect(localStorage.getItem('radicle.theme')).toBe('dark');
    expect(localStorage.getItem('radicle:celebrated:PA:m1')).toBe('1');
    expect(localStorage.getItem('gumball-factory.theme')).toBeNull();
    expect(localStorage.getItem('other')).toBe('x');
  });

  it('keeps a value already saved under the new name', () => {
    localStorage.setItem('gumball-factory.lang', 'en');
    localStorage.setItem('radicle.lang', 'es');
    migrateLegacyStorage(localStorage);
    expect(localStorage.getItem('radicle.lang')).toBe('es');
    expect(localStorage.getItem('gumball-factory.lang')).toBeNull();
  });
});
