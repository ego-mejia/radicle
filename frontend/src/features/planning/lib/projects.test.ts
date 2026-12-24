import { describe, expect, it } from 'vitest';
import { AREA_COLORS } from '../../../styles/theme';
import { projectTones, selectedKeys } from './projects';

const ALL = ['EGOMN', 'RAD', 'VG'];

describe('planning projects', () => {
  it('reads the keys from the URL, keeping only the ones you can see', () => {
    expect(selectedKeys(undefined, ALL)).toEqual([]);
    expect(selectedKeys('vg, RAD', ALL)).toEqual(['RAD', 'VG']);
    expect(selectedKeys('SECRET', ALL)).toEqual([]);
  });

  it('gives each project a color by its place', () => {
    expect(projectTones(ALL).get('RAD')).toBe(Object.values(AREA_COLORS)[1]);
  });
});
