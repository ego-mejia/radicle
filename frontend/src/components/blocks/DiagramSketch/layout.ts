import type { Sketch, SketchNode } from './parse';

const H = 34;
const GAP = { across: 40, down: 26, beside: 14 };
const LETTERS = 15;
const TURN = 22; // room for the lines that go back

export type Box = SketchNode & { x: number; y: number; text: string };
export type Drawing = {
  width: number;
  height: number;
  w: number;
  h: number;
  boxes: Box[];
  lines: string[];
};

/** The links that don't close a loop; the ones that do go back to a box before. */
function split({ nodes, links }: Sketch) {
  const state = new Map<string, 'open' | 'done'>();
  const ahead: [string, string][] = [];
  const back: [string, string][] = [];
  const visit = (id: string) => {
    state.set(id, 'open');
    for (const link of links.filter(([a]) => a === id)) {
      if (state.get(link[1]) === 'open') back.push(link);
      else {
        ahead.push(link);
        if (!state.has(link[1])) visit(link[1]);
      }
    }
    state.set(id, 'done');
  };
  for (const { id } of nodes) if (!state.has(id)) visit(id);
  return { ahead, back };
}

/** Where each box goes: one step after the furthest one that leads to it. */
export function layout(sketch: Sketch): Drawing {
  const { nodes, links, across } = sketch;
  const { ahead, back } = split(sketch);
  const step = new Map(nodes.map((n) => [n.id, 0]));
  for (let turn = 1; turn < nodes.length; turn += 1)
    for (const [a, b] of ahead) step.set(b, Math.max(step.get(b)!, step.get(a)! + 1));

  const cut = (label: string) =>
    label.length > LETTERS ? `${label.slice(0, LETTERS - 1)}…` : label;
  const w = Math.max(...nodes.map((n) => Math.max(54, cut(n.label).length * 7.4 + 18)));
  const rows: SketchNode[][] = [];
  for (const n of nodes) (rows[step.get(n.id)!] ??= []).push(n);
  const widest = Math.max(...rows.map((r) => r.length));
  const beside = (across ? H : w) + GAP.beside;
  const along = across ? w + GAP.across : H + GAP.down;
  const boxes = rows.flatMap((row, i) =>
    row.map((n, j) => {
      const side = (j + (widest - row.length) / 2) * beside;
      const at = across ? { x: i * along, y: side } : { x: side, y: i * along };
      return { ...n, ...at, text: cut(n.label) };
    }),
  );
  const of = new Map(boxes.map((b) => [b.id, b]));
  const long = (rows.length - 1) * along + (across ? w : H);
  const wide = widest * beside - GAP.beside;

  // A reply to someone says nothing new here; a loop goes around the boxes.
  const around = back.filter(([a, b]) => !links.some(([c, d]) => c === b && d === a));
  const lines = [
    ...ahead.map(([a, b]) => {
      const [p, q] = [of.get(a)!, of.get(b)!];
      return across
        ? `M${p.x + w} ${p.y + H / 2}L${q.x} ${q.y + H / 2}`
        : `M${p.x + w / 2} ${p.y + H}L${q.x + w / 2} ${q.y}`;
    }),
    ...around.map(([a, b]) => {
      const [p, q] = [of.get(a)!, of.get(b)!];
      const out = wide + TURN;
      return across
        ? `M${p.x + w / 2} ${p.y + H}C${p.x + w / 2} ${out} ${q.x + w / 2} ${out} ${q.x + w / 2} ${q.y + H}`
        : `M${p.x + w} ${p.y + H / 2}C${out} ${p.y + H / 2} ${out} ${q.y + H / 2} ${q.x + w} ${q.y + H / 2}`;
    }),
  ];
  const [width, height] = across
    ? [long, wide + (around.length ? TURN : 0)]
    : [wide + (around.length ? TURN : 0), long];
  return { width, height, w, h: H, boxes, lines };
}
