import { describe, expect, it } from 'vitest';
import { catalogJson, mergeImport, parseCatalog, rulesFromText } from './tagCatalog';

const QUICK = { tag: 'quick-fix', description: 'Arreglo chico', rules: ['2 h o menos'] };

describe('tag catalog JSON', () => {
  it('exports exactly tag, description and rules', () => {
    expect(JSON.parse(catalogJson([{ tag: 'infra' }]))).toEqual([
      { tag: 'infra', description: '', rules: [] },
    ]);
  });

  it('reads an import and says what is wrong', () => {
    expect(parseCatalog('[{"tag": "#Infra"}]')).toEqual([
      { tag: 'infra', description: '', rules: [] },
    ]);
    expect(parseCatalog('{"tag": "x"')).toEqual({ code: 'json' });
    expect(parseCatalog('{"tag": "x"}')).toEqual({ code: 'list' });
    expect(parseCatalog('[{"tag": "a"}, {"rules": []}]')).toEqual({ code: 'entry', index: 1 });
    expect(parseCatalog('[{"tag": "a", "rules": "corto"}]')).toEqual({ code: 'entry', index: 0 });
    expect(parseCatalog('[null]')).toEqual({ code: 'entry', index: 0 });
  });

  it('merges an import: same tag updates, new ones go last', () => {
    const simple = { tag: 'simple', description: 'Hasta 4 h', rules: [] };
    const merged = mergeImport([QUICK, simple], [{ ...simple, description: '4 h' }, { tag: 'x' }]);
    expect(merged.map((e) => [e.tag, e.description])).toEqual([
      ['quick-fix', 'Arreglo chico'],
      ['simple', '4 h'],
      ['x', undefined],
    ]);
  });

  it('takes one rule per line', () => {
    expect(rulesFromText(' estimate_hours <= 4 \n\n sin tablas nuevas')).toEqual([
      'estimate_hours <= 4',
      'sin tablas nuevas',
    ]);
  });
});
