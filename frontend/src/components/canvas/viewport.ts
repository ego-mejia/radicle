export type Point = { x: number; y: number };
export type Rect = Point & { w: number; h: number };
/** Where the world's origin lands on the screen, and how big it looks. */
export type Viewport = Point & { zoom: number };

export const MIN_ZOOM = 0.3;
export const MAX_ZOOM = 1.5;
const clamp = (zoom: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));

export function toWorld(view: Viewport, screen: Point): Point {
  return { x: (screen.x - view.x) / view.zoom, y: (screen.y - view.y) / view.zoom };
}

/** Zoom while the point under the pointer stays where it is. */
export function zoomAt(view: Viewport, screen: Point, zoom: number): Viewport {
  const next = clamp(zoom);
  const world = toWorld(view, screen);
  return { x: screen.x - world.x * next, y: screen.y - world.y * next, zoom: next };
}

/** The rectangle that holds every one of them; null without any. */
export function bounds(rects: Rect[]): Rect | null {
  if (!rects.length) return null;
  const x = Math.min(...rects.map((r) => r.x));
  const y = Math.min(...rects.map((r) => r.y));
  return {
    x,
    y,
    w: Math.max(...rects.map((r) => r.x + r.w)) - x,
    h: Math.max(...rects.map((r) => r.y + r.h)) - y,
  };
}

/** See everything, never bigger than its real size nor smaller than `smallest`. */
export function fit(
  rects: Rect[],
  size: { w: number; h: number },
  smallest = MIN_ZOOM,
  margin = 48,
): Viewport {
  const all = bounds(rects);
  if (!all || !size.w || !size.h) return { x: margin, y: margin, zoom: 1 };
  const whole = Math.min(1, (size.w - margin * 2) / all.w, (size.h - margin * 2) / all.h);
  const zoom = clamp(Math.max(smallest, whole));
  // Too big even at the smallest zoom: start at its top left corner, where a flow begins.
  const at = (room: number, start: number, length: number) =>
    length * zoom > room - margin
      ? margin - start * zoom
      : (room - length * zoom) / 2 - start * zoom;
  return { x: at(size.w, all.x, all.w), y: at(size.h, all.y, all.h), zoom };
}

/** Moves as little as needed to see all of `rect`, clear of what floats over the edges. */
export function reveal(
  view: Viewport,
  rect: Rect,
  size: { w: number; h: number },
  edge: { x: number; top: number; bottom: number },
): Viewport {
  const x = rect.x * view.zoom + view.x;
  const y = rect.y * view.zoom + view.y;
  // Its start wins when it does not fit whole.
  const by = (at: number, length: number, from: number, to: number) =>
    Math.max(from - at, Math.min(0, to - (at + length)));
  const dx = by(x, rect.w * view.zoom, edge.x, size.w - edge.x);
  const dy = by(y, rect.h * view.zoom, edge.top, size.h - edge.bottom);
  return dx || dy ? { ...view, x: view.x + dx, y: view.y + dy } : view;
}

/** A line that leaves to the right and arrives from the left, also when it goes back. */
export function curve(from: Point, to: Point): string {
  const back = to.x < from.x + 24;
  const pull = back
    ? Math.max(90, Math.min(220, (from.x - to.x) / 2))
    : Math.max(40, (to.x - from.x) / 2);
  if (!back)
    return `M${from.x} ${from.y} C${from.x + pull} ${from.y} ${to.x - pull} ${to.y} ${to.x} ${to.y}`;
  const low = dip(from, to);
  const mid = (from.x + to.x) / 2;
  return (
    `M${from.x} ${from.y} C${from.x + pull} ${from.y} ${from.x + pull} ${low} ${mid} ${low}` +
    ` S${to.x - pull} ${to.y} ${to.x} ${to.y}`
  );
}

/** How low a line that goes back passes: between the two rows when it starts the next one,
 * else below both ends. */
function dip(from: Point, to: Point): number {
  if (to.y - from.y > 110) return (from.y + to.y) / 2;
  return Math.max(from.y, to.y) + 150;
}

/** The middle of `curve`, for its label. */
export function middle(from: Point, to: Point): Point {
  const back = to.x < from.x + 24;
  return { x: (from.x + to.x) / 2, y: back ? dip(from, to) : (from.y + to.y) / 2 };
}
