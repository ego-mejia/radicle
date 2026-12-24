import { describe, expect, it } from 'vitest';
import { normalizeTag, rulesFromText } from './tagCatalog';

describe('tag catalog entries', () => {
  it('writes tags like ticket tags', () => {
    expect(normalizeTag(' #Quick-Fix ')).toBe('quick-fix');
  });

  it('takes one rule per line', () => {
    expect(rulesFromText(' estimate_hours <= 4 \n\n sin tablas nuevas')).toEqual([
      'estimate_hours <= 4',
      'sin tablas nuevas',
    ]);
  });
});
