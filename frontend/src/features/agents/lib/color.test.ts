import { describe, expect, it } from 'vitest';
import { agentColor, tint } from './color';

describe('agent colors', () => {
  it('darkens and lightens a hex color', () => {
    expect(tint('#808080', -0.5)).toBe('#404040');
    expect(tint('#808080', 0.5)).toBe('#C0C0C0');
    expect(tint('#F0A33A', 0)).toBe('#F0A33A');
  });

  it('falls back when the agent has no valid color', () => {
    expect(agentColor(null, '#7BC62D')).toBe('#7BC62D');
    expect(agentColor('red', '#7BC62D')).toBe('#7BC62D');
    expect(agentColor('#36AFCF', '#7BC62D')).toBe('#36AFCF');
  });
});
