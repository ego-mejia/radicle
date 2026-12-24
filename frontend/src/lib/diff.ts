export type DiffLine = { kind: 'same' | 'added' | 'removed'; text: string };

/** Past this many pairs of lines, comparing them all would freeze the page. */
const MAX_PAIRS = 4_000_000;

/** Line diff by longest common subsequence. What is equal at the start and at the end is left
 * out of the work, and two very long texts come out whole, one removed and one added: a change
 * is never hidden. */
export function diffLines(before: string, after: string): DiffLine[] {
  const a = before.split('\n');
  const b = after.split('\n');
  const shorter = Math.min(a.length, b.length);
  let start = 0;
  while (start < shorter && a[start] === b[start]) start++;
  let end = 0;
  while (end < shorter - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  const same = (text: string): DiffLine => ({ kind: 'same', text });
  return [
    ...a.slice(0, start).map(same),
    ...middle(a.slice(start, a.length - end), b.slice(start, b.length - end)),
    ...a.slice(a.length - end).map(same),
  ];
}

function middle(a: string[], b: string[]): DiffLine[] {
  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  if (a.length * b.length <= MAX_PAIRS) {
    const lcs: number[][] = Array.from({ length: a.length + 1 }, () =>
      new Array<number>(b.length + 1).fill(0),
    );
    for (let x = a.length - 1; x >= 0; x--) {
      for (let y = b.length - 1; y >= 0; y--) {
        lcs[x]![y] =
          a[x] === b[y] ? lcs[x + 1]![y + 1]! + 1 : Math.max(lcs[x + 1]![y]!, lcs[x]![y + 1]!);
      }
    }
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) {
        out.push({ kind: 'same', text: a[i]! });
        i++;
        j++;
      } else if (lcs[i + 1]![j]! >= lcs[i]![j + 1]!) {
        out.push({ kind: 'removed', text: a[i++]! });
      } else {
        out.push({ kind: 'added', text: b[j++]! });
      }
    }
  }
  while (i < a.length) out.push({ kind: 'removed', text: a[i++]! });
  while (j < b.length) out.push({ kind: 'added', text: b[j++]! });
  return out;
}

/** Equal lines kept around each change; the ones between are folded. */
const AROUND = 3;

/** The diff in pieces, with the long runs of equal lines apart so they can stay folded. */
export function foldDiff(lines: DiffLine[]): { folded: boolean; lines: DiffLine[] }[] {
  const near = lines.map(() => false);
  lines.forEach((line, i) => {
    if (line.kind === 'same') return;
    near.fill(true, Math.max(0, i - AROUND), Math.min(lines.length, i + AROUND + 1));
  });
  const out: { folded: boolean; lines: DiffLine[] }[] = [];
  lines.forEach((line, i) => {
    const last = out.at(-1);
    if (last && last.folded === !near[i]) last.lines.push(line);
    else out.push({ folded: !near[i], lines: [line] });
  });
  return out;
}
