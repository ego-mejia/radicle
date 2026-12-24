import { describe, expect, it } from 'vitest';
import { darkTheme, inkTheme, lightTheme, PROJECT_COLOR_NAMES, type Theme } from './theme';

function channel(hex: string, i: number): number {
  const c = parseInt(hex.slice(i, i + 2), 16) / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  return 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
}

function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

describe.each<[string, Theme]>([
  ['light', lightTheme],
  ['dark', darkTheme],
])('the %s theme (ADR 0053)', (_, theme) => {
  const { color } = theme;

  it('uses lime as the main color, never the dark green', () => {
    expect(color.accent).toBe('#C6F432');
    expect(color.accentFill).toBe('#C6F432');
  });

  it('keeps accent text, content green and text on lime at 4.5:1 or more', () => {
    for (const surface of [color.bg, color.surface]) {
      expect(contrast(color.accentText, surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(color.green, surface)).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(color.onAccent, color.accentFill)).toBeGreaterThanOrEqual(4.5);
  });
});

describe.each<[string, Theme]>([
  ['light', lightTheme],
  ['dark', darkTheme],
  ['sidebar', inkTheme],
])('the project colors in the %s theme (RAD-207)', (_, { color, project }) => {
  it.each(PROJECT_COLOR_NAMES)('%s reads at 4.5:1 or more on every surface', (name) => {
    for (const surface of [color.bg, color.surface, color.surface2])
      expect(contrast(project[name], surface)).toBeGreaterThanOrEqual(4.5);
  });
});
