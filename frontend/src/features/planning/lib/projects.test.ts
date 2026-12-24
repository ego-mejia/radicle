import { describe, expect, it } from 'vitest';
import { planningTab, projectTones, selectedKeys, toggleKey } from './projects';

const ALL = ['EGOMN', 'RAD', 'VG'];

describe('planning projects', () => {
  it('reads the keys from the URL, keeping only the ones you can see', () => {
    expect(selectedKeys(undefined, ALL)).toEqual([]);
    expect(selectedKeys('vg, RAD', ALL)).toEqual(['RAD', 'VG']);
    expect(selectedKeys('SECRET', ALL)).toEqual([]);
  });

  it('picks one project from Todos, then adds and removes', () => {
    expect(toggleKey([], 'RAD', ALL)).toBe('RAD');
    expect(toggleKey(['RAD'], 'EGOMN', ALL)).toBe('EGOMN,RAD');
    expect(toggleKey(['EGOMN', 'RAD'], 'RAD', ALL)).toBe('EGOMN');
  });

  it('goes back to Todos when none or every project is left', () => {
    expect(toggleKey(['RAD'], 'RAD', ALL)).toBeUndefined();
    expect(toggleKey(['RAD', 'VG'], 'EGOMN', ALL)).toBeUndefined();
    expect(toggleKey(['RAD'], null, ALL)).toBeUndefined();
  });

  it('gives each project its own color', () => {
    const projects = [
      { key: 'RAD', color: 'teal' as const },
      { key: 'VG', color: 'red' as const },
    ];
    expect(projectTones(projects).get('VG')).toBe('red');
  });

  it('reads the tab from the URL, or starts on the first one', () => {
    expect(planningTab('sprints')).toBe('sprints');
    expect(planningTab('nope')).toBe('roadmap');
  });
});
