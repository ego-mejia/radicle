import { describe, expect, it } from 'vitest';
import { Engine, kf } from './engine';
import { renderRadi } from './render';

const run = (engine: Engine, seconds: number) => {
  let frame = engine.step(0);
  for (let t = 0; t < seconds; t += 1 / 60) frame = engine.step(1 / 60);
  return frame;
};

describe('Radi engine', () => {
  it('eases between keys', () => {
    expect(
      kf(0.5, [
        [0, 0],
        [1, 10],
      ]),
    ).toBe(5);
    expect(
      kf(2, [
        [0, 0],
        [1, 10],
      ]),
    ).toBe(10);
  });

  it('looks toward the pointer, eyes before body', () => {
    const radi = new Engine();
    radi.look(300, -200);
    const early = run(radi, 0.08);
    expect(early.eyeX).toBeGreaterThan(early.bodyX);
    const settled = run(radi, 2);
    expect(settled.eyeX).toBeGreaterThan(0.5);
    expect(settled.eyeY).toBeLessThan(0);
  });

  it('grows and opens his eyes when hovered', () => {
    const radi = new Engine();
    radi.setHover(true);
    expect(run(radi, 1.5).hover).toBeCloseTo(1, 1);
  });

  it('thinks with one brow down and naps when nobody moves', () => {
    const radi = new Engine();
    radi.setExpression('thinking');
    const thinking = run(radi, 1);
    expect(thinking.browL).toBeGreaterThan(0.5);
    expect(thinking.browR).toBeLessThan(-0.5);
    expect(renderRadi(radi.rig, thinking)).toContain('rotate(');
    radi.sleepAfter = 1;
    expect(run(radi, 2).sleepy).toBeGreaterThan(0.9);
    radi.look(10, 10);
    expect(radi.current).toBe('thinking');
  });

  it('smiles with both eyes and winks with one', () => {
    const arcs = (svg: string) => svg.match(/fill="none" stroke="#17181B"/g)?.length ?? 0;
    const happy = new Engine();
    happy.setExpression('happy');
    expect(arcs(renderRadi(happy.rig, run(happy, 1)))).toBe(2);
    const wink = new Engine();
    wink.play('wink');
    const svg = renderRadi(wink.rig, run(wink, 0.4));
    expect(arcs(svg)).toBe(1);
    expect(svg.match(/<ellipse[^>]+fill="#17181B"/g)).toHaveLength(1);
  });

  it('looks toward the pointer with the sprout art', () => {
    const eyeX = (svg: string) =>
      Number(svg.match(/<ellipse cx="([\d.]+)"[^>]+fill="#17181B"/)![1]);
    const still = new Engine();
    const right = new Engine();
    right.look(400, 0);
    const a = renderRadi(still.rig, run(still, 0.5));
    const b = renderRadi(right.rig, run(right, 0.5));
    expect(eyeX(b)).toBeGreaterThan(eyeX(a) + 2);
    expect(b).toContain('viewBox="9 4 82 82"');
  });
});
