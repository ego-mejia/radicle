import { describe, expect, it } from 'vitest';
import { planRow, planView } from '../test/fixtures';
import { COLUMNS, reorder, toggled, typedRows } from './table';

describe('table', () => {
  it('turns a value on and off in the fixed order', () => {
    expect(toggled(['next', 'lead'], 'end', COLUMNS)).toEqual(['lead', 'end', 'next']);
    expect(toggled(['lead', 'end'], 'end', COLUMNS)).toEqual(['lead']);
  });

  it('keeps the order of the projects a view had', () => {
    expect(reorder(['VG', 'RAD'], ['PA', 'RAD', 'VG'])).toEqual(['VG', 'RAD', 'PA']);
    expect(reorder(['VG', 'RAD'], ['RAD'])).toEqual(['RAD']);
  });

  it('copies only what someone typed', () => {
    const lead = { handle: 'monica', display_name: 'Mónica', kind: 'human' as const };
    const rows = [planRow('RAD', 'Radicle', { typed: ['end'], lead }), planRow('VG', 'VitaeGap')];
    expect(typedRows(planView({ rows }))).toEqual({
      RAD: { end: '2027-01-31', lead: 'monica' },
      VG: {},
    });
    expect(typedRows(undefined)).toBeUndefined();
  });
});
