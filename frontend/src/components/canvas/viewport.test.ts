import { describe, expect, it } from 'vitest';
import {
  bounds,
  curve,
  fit,
  MAX_ZOOM,
  middle,
  MIN_ZOOM,
  reveal,
  toWorld,
  zoomAt,
} from './viewport';

describe('viewport', () => {
  it('keeps the point under the pointer when it zooms, within its limits', () => {
    const view = { x: 100, y: 50, zoom: 1 };
    const pointer = { x: 300, y: 250 };
    const closer = zoomAt(view, pointer, 1.2);
    expect(toWorld(closer, pointer).x).toBeCloseTo(toWorld(view, pointer).x);
    expect(toWorld(closer, pointer).y).toBeCloseTo(toWorld(view, pointer).y);
    expect(zoomAt(view, pointer, 9).zoom).toBe(MAX_ZOOM);
    expect(zoomAt(view, pointer, 0).zoom).toBe(MIN_ZOOM);
  });

  it('fits everything, centered, and starts at the left when it cannot', () => {
    const rects = [
      { x: 0, y: 0, w: 200, h: 100 },
      { x: 600, y: 300, w: 200, h: 100 },
    ];
    expect(bounds(rects)).toEqual({ x: 0, y: 0, w: 800, h: 400 });
    const view = fit(rects, { w: 500, h: 500 });
    expect(view.zoom).toBeCloseTo((500 - 96) / 800);
    expect(view.x).toBeCloseTo(48);
    expect(fit(rects, { w: 2000, h: 1000 }).zoom).toBe(1);
    const long = fit([{ x: 40, y: 0, w: 9000, h: 100 }], { w: 500, h: 500 });
    expect(long.x).toBeCloseTo(48 - 40 * MIN_ZOOM);
    expect(fit([], { w: 500, h: 500 }).zoom).toBe(1);
  });

  it('stays readable when asked, and moves only what it takes to see something', () => {
    const size = { w: 500, h: 500 };
    expect(fit([{ x: 0, y: 0, w: 2000, h: 100 }], size, 0.75)).toMatchObject({ zoom: 0.75, x: 48 });
    const edge = { x: 20, top: 60, bottom: 40 };
    const view = { x: 0, y: 0, zoom: 1 };
    expect(reveal(view, { x: 100, y: 100, w: 100, h: 100 }, size, edge)).toBe(view);
    expect(reveal(view, { x: 450, y: 0, w: 100, h: 100 }, size, edge)).toMatchObject({
      x: -70,
      y: 60,
    });
    // Taller than the room there is: its top shows.
    expect(reveal(view, { x: 100, y: 300, w: 100, h: 900 }, size, edge).y).toBe(-240);
  });

  it('goes under the steps when a line goes back', () => {
    const from = { x: 800, y: 100 };
    const to = { x: 0, y: 40 };
    expect(middle(from, to)).toEqual({ x: 400, y: 250 });
    expect(curve(from, to)).toContain('400 250');
    expect(middle(to, from)).toEqual({ x: 400, y: 70 });
    expect(curve(to, from)).toBe('M0 40 C400 40 400 100 800 100');
  });
});
