import { describe, expect, it } from 'vitest';
import {
  SPROUT_KINDS,
  eyes,
  isSproutKind,
  lite,
  mix,
  REST,
  sproutSvg,
  suggestSprout,
} from './sprout';

const ovals = (svg: string) => svg.match(/<ellipse cx="[^"]+" cy="[^"]+" rx="[^"]+" ry="[^"]+" fill="#17181B"/g) ?? []; // prettier-ignore
const arcs = (svg: string) => svg.match(/<path d="M[^"]+" fill="none" stroke="#17181B"/g) ?? [];

describe('sprout art', () => {
  it('suggests a sprout from the role, in English or Spanish', () => {
    expect(suggestSprout('Backend')).toBe('bolt');
    expect(suggestSprout('Frontend')).toBe('pixels');
    expect(suggestSprout('Review y QA')).toBe('magnifier');
    expect(suggestSprout('Docs')).toBe('feather');
    expect(suggestSprout('Infra')).toBe('fan');
    expect(suggestSprout('Te acompaña')).toBe('leaves');
    expect(suggestSprout(null)).toBe('leaves');
    expect(isSproutKind('fan')).toBe(true);
    expect(isSproutKind('rocket')).toBe(false);
  });

  it('mixes colors toward white and black', () => {
    expect(mix('#000000', '#FFFFFF', 0.5)).toBe('#808080');
    expect(lite('#C6F432', 0)).toBe('#C6F432');
  });

  it('draws every sprout with unique gradient ids', () => {
    for (const sprout of SPROUT_KINDS) {
      const svg = sproutSvg({ color: '#36AFCF', sprout, id: `a:${sprout}` });
      expect(svg).toContain(`id="a${sprout}-b"`);
      expect(svg).toContain(`url(#a${sprout}-l)`);
      expect(ovals(svg)).toHaveLength(2);
    }
  });

  it('keeps Radi green and gives agents leaves of their color', () => {
    const radi = sproutSvg({ color: '#C6F432', sprout: 'leaves', greenLeaves: true, id: 'r' });
    expect(radi).toContain('stop-color="#E0FA74"');
    const agent = sproutSvg({ color: '#E95FA2', sprout: 'pixels', id: 'p' });
    expect(agent).not.toContain('#E0FA74');
    expect(agent).toContain(`stop-color="${lite('#E95FA2', 0.3)}"`);
  });

  it('falls back to Radi color for a color that is not #RRGGBB', () => {
    const svg = sproutSvg({ color: 'red" onload="x', sprout: 'leaves', id: 'x' });
    expect(svg).not.toContain('onload');
  });

  it('shows each expression with its eyes', () => {
    expect(ovals(eyes(REST))).toHaveLength(2);
    expect(arcs(eyes({ ...REST, happy: 1 }))).toHaveLength(2);
    const wink = eyes({ ...REST, wink: 1 });
    expect([arcs(wink).length, ovals(wink).length]).toEqual([1, 1]);
    expect(arcs(eyes({ ...REST, lid: 1 }))).toHaveLength(2);
    const small = (svg: string) => Number(svg.match(/ry="([\d.]+)"/)![1]);
    expect(small(eyes({ ...REST, focus: 1 }))).toBeLessThan(small(eyes(REST)));
  });

  it('moves the eyes toward where it looks', () => {
    const x = (svg: string) => Number(svg.match(/cx="([\d.]+)"/)![1]);
    expect(x(eyes({ ...REST, eyeX: 1 }))).toBeGreaterThan(x(eyes(REST)));
    expect(x(eyes({ ...REST, eyeX: -1 }))).toBeLessThan(x(eyes(REST)));
  });

  it('draws z when asleep', () => {
    const svg = sproutSvg({ color: '#C6F432', sprout: 'leaves', id: 's' }, { lid: 1, sleepy: 1, time: 0.6 }); // prettier-ignore
    expect(svg).toContain('>z</text>');
  });
});
