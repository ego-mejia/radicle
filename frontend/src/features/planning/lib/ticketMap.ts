import { curve, type Point, type Rect } from '../../../components/canvas/viewport';
import type { MilestoneWaves, PlannedTicket, WaveLink } from '../../../services/api/milestoneWaves';

export const CARD_W = 236;
export const CARD_H = 88;
const GAP_X = 88;
const GAP_Y = 22;
/** The room of the wave's name, over its tickets. */
export const HEAD = 40;
const COLUMN = CARD_W + GAP_X;

export type Spot = Rect & { ticket: PlannedTicket; wave: number };
export type Column = { wave: number; x: number; count: number; done: number; current: boolean };
export type TicketMap = { spots: Map<string, Spot>; columns: Column[]; height: number };

export const columnX = (wave: number) => (wave - 1) * COLUMN;

/** The wave under a point of the board; the space after a column still belongs to it. */
export const waveAt = (x: number, last: number) =>
  Math.min(last, Math.max(1, Math.floor((x + GAP_X / 2) / COLUMN) + 1));

/** A column per wave. Each ticket goes near the ones it waits for, so fewer arrows cross. */
export function layout(plan: Pick<MilestoneWaves, 'waves'>): TicketMap {
  const spots = new Map<string, Spot>();
  const last = Math.max(0, ...plan.waves.map((w) => w.wave));
  let rows = 1;
  const columns = Array.from({ length: last }, (_, i): Column => {
    const wave = plan.waves.find((w) => w.wave === i + 1);
    const x = columnX(i + 1);
    const near = (ticket: PlannedTicket, own: number) => {
      const before = ticket.blocked_by.flatMap((key) => spots.get(key)?.y ?? []);
      return before.length ? before.reduce((a, b) => a + b, 0) / before.length : own;
    };
    const ordered = (wave?.tickets ?? [])
      .map((ticket, n) => ({ ticket, at: near(ticket, HEAD + n * (CARD_H + GAP_Y)) }))
      .sort((a, b) => a.at - b.at);
    ordered.forEach(({ ticket }, n) =>
      spots.set(ticket.key, {
        ticket,
        wave: i + 1,
        x,
        y: HEAD + n * (CARD_H + GAP_Y),
        w: CARD_W,
        h: CARD_H,
      }),
    );
    rows = Math.max(rows, ordered.length);
    return {
      wave: i + 1,
      x,
      count: ordered.length,
      done: wave?.load.done ?? 0,
      current: wave?.current ?? false,
    };
  });
  return { spots, columns, height: HEAD + rows * (CARD_H + GAP_Y) };
}

export type Arrow = {
  link: WaveLink;
  path: string;
  /** Its middle, for the button that takes it away. */
  at: Point;
  state: 'done' | 'waiting' | 'early';
};

export const wayOut = (s: Rect): Point => ({ x: s.x + s.w, y: s.y + s.h / 2 });
export const wayIn = (s: Rect): Point => ({ x: s.x, y: s.y + s.h / 2 });

/** The space between two rows closest to that height: it is free in every column. */
const laneAt = (y: number) => {
  const row = Math.max(1, Math.round((y + 1 - HEAD + GAP_Y / 2) / (CARD_H + GAP_Y)));
  return HEAD + row * (CARD_H + GAP_Y) - GAP_Y / 2;
};

/** Over whole waves, the arrow goes between their rows, so no card hides it. */
function over(a: Point, b: Point): Pick<Arrow, 'path' | 'at'> {
  const lane = laneAt((a.y + b.y) / 2);
  const [from, to] = [a.x + GAP_X, b.x - GAP_X];
  const half = GAP_X / 2;
  return {
    path:
      `M${a.x} ${a.y} C${a.x + half} ${a.y} ${from - half} ${lane} ${from} ${lane}` +
      ` H${to} C${to + half} ${lane} ${b.x - half} ${b.y} ${b.x} ${b.y}`,
    at: { x: (from + to) / 2, y: lane },
  };
}

/** The arrows from who blocks to who waits. One that goes to the same wave or to an earlier
 * one is not in order: it goes around by the side. */
export function arrows(links: WaveLink[], spots: Map<string, Spot>): Arrow[] {
  return links.flatMap((link) => {
    const from = spots.get(link.source);
    const to = spots.get(link.target);
    if (!from || !to) return [];
    const done = from.ticket.status.category === 'done';
    const a = wayOut(from);
    if (from.wave < to.wave) {
      const b = wayIn(to);
      const near = to.wave - from.wave === 1;
      const line = near
        ? { path: curve(a, b), at: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }
        : over(a, b);
      return {
        link,
        ...line,
        state: done ? ('done' as const) : ('waiting' as const),
      };
    }
    const b = wayOut(to);
    const side = Math.max(a.x, b.x) + GAP_X * 0.6;
    return {
      link,
      path: `M${a.x} ${a.y} C${side} ${a.y} ${side} ${b.y} ${b.x} ${b.y}`,
      at: { x: (a.x + b.x) / 8 + side * 0.75, y: (a.y + b.y) / 2 },
      state: done ? ('done' as const) : ('early' as const),
    };
  });
}
