/** A row of the plan before its tickets exist (RAD-199). */
export type Row = {
  id: string;
  title: string;
  description: string;
  area: string;
  /** At the same time as the one before; the first one starts anyway. */
  parallel: boolean;
};

let count = 0;
export const newRow = (more: Partial<Row> = {}): Row => ({
  id: `row-${(count += 1)}`,
  title: '',
  description: '',
  area: '',
  parallel: false,
  ...more,
});

const MARK = /^(?:[-*+•]|\d+[.)])(?:\s+|$)(?:\[[ xX]\]\s*)?/;
const HEADING = /^#{1,6}\s/;

/** The tickets of a pasted list, one per line. The lines together go in parallel; an empty
 * line or a heading starts what comes after. Lines further in are the ticket's checklist. */
export function parsePlan(text: string): Pick<Row, 'title' | 'description' | 'parallel'>[] {
  const rows: Pick<Row, 'title' | 'description' | 'parallel'>[] = [];
  const lines = text.replace(/\t/g, '  ').split(/\r?\n/);
  const left = Math.min(...lines.filter((l) => l.trim()).map((l) => l.search(/\S/)));
  let begins = true;
  for (const line of lines) {
    const said = line.trim();
    if (!said || HEADING.test(said)) {
      begins = true;
      continue;
    }
    const words = said.replace(MARK, '').trim();
    if (!words) continue;
    const last = rows[rows.length - 1];
    if (last && !begins && line.search(/\S/) > left) {
      last.description += `${last.description && '\n'}- [ ] ${words}`;
      continue;
    }
    rows.push({ title: words.slice(0, 200), description: '', parallel: !begins });
    begins = false;
  }
  return rows;
}

/** The wave each row lands in, from where the first ones go. */
export function wavesOf(rows: Pick<Row, 'parallel'>[], first: number): number[] {
  let wave = first;
  return rows.map((row, i) => (i > 0 && !row.parallel ? (wave += 1) : wave));
}
