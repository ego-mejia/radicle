import type { Point, Rect } from '../../../components/canvas/viewport';
import { waysOut, type Definition, type Stage } from './definition';

export const NODE_W = 248;
export const HEAD = 58;
export const PORT_ROW = 28;
/** What starts the flow, on the left of its first step. */
export const START_W = 190;
export const START_GAP = 48;
export const GAP_X = 92;
const GAP_Y = 64;
/** From a node's top to the middle of its way in and of its only way out. */
const MIDDLE = HEAD / 2;

/** How tall a closed node is: its head, plus a row per way out when it has several. */
export const nodeHeight = (s: Stage) =>
  HEAD + (s.ports.out.length > 1 ? s.ports.out.length * PORT_ROW + 6 : 0);

export const nodeRect = (s: Stage): Rect => ({ ...s.position, w: NODE_W, h: nodeHeight(s) });

export const startAt = (first: Stage): Point => ({
  x: first.position.x - START_W - START_GAP,
  y: first.position.y,
});

export const wayIn = (s: Stage): Point => ({ x: s.position.x, y: s.position.y + MIDDLE });

/** Where the port shows, from the node's top left corner. */
export function portAt(s: Stage, port: string): Point {
  const i = s.ports.out.indexOf(port);
  const row = HEAD + Math.max(0, i) * PORT_ROW + PORT_ROW / 2;
  return { x: NODE_W, y: s.ports.out.length > 1 ? row : MIDDLE };
}

export function wayOut(s: Stage, port: string): Point {
  const at = portAt(s, port);
  return { x: s.position.x + at.x, y: s.position.y + at.y };
}

/** A column per step away from the start, each centered on the first one. */
export function arrange(d: Definition): Definition {
  const depth = new Map([[d.start, 0]]);
  for (const [key, n] of depth)
    for (const e of waysOut(d, key)) if (!depth.has(e.to)) depth.set(e.to, n + 1);
  const last = Math.max(...depth.values());
  const columns: Stage[][] = [];
  for (const s of d.stages) (columns[depth.get(s.key) ?? last + 1] ??= []).push(s);
  const at = new Map<string, Point>();
  columns.forEach((column, i) => {
    const tall = column.reduce((h, s) => h + nodeHeight(s) + GAP_Y, -GAP_Y);
    let y = -tall / 2;
    for (const s of column) {
      at.set(s.key, { x: i * (NODE_W + GAP_X), y: Math.round(y) });
      y += nodeHeight(s) + GAP_Y;
    }
  });
  return { ...d, stages: d.stages.map((s) => ({ ...s, position: at.get(s.key)! })) };
}

/** Flows made over MCP often come without positions, one stage on top of another. */
export function placed(d: Definition): Definition {
  const spots = new Set(d.stages.map((s) => `${s.position.x},${s.position.y}`));
  return spots.size < d.stages.length ? arrange(d) : d;
}
