import { describe, expect, it } from 'vitest';
import i18n from '../../../i18n';
import { planRow, planView } from '../test/fixtures';
import { cells, toCsv } from './tableText';

describe('tableText', () => {
  it('has the columns of the view, with dates for people or for a spreadsheet', () => {
    const view = planView({
      columns: ['lead', 'end', 'progress', 'state'],
      rows: [
        planRow('RAD', 'Radicle', { percent: 33.4 }),
        planRow('VG', 'VitaeGap', { end: null }),
      ],
    });
    expect(cells(view, i18n.t, 'data')).toEqual([
      ['Project', 'Lead', 'End', 'Progress', 'State'],
      ['Radicle', '', '2027-01-31', '33%', 'On track'],
      ['VitaeGap', '', '', '25%', 'On track'],
    ]);
    expect(cells(view, i18n.t, 'text')[1]![2]).toBe('Jan 31, 2027');
  });

  it('writes a CSV that a spreadsheet opens without running anything', () => {
    expect(
      toCsv([
        ['a,b', 'di "hola"'],
        ['=SUM(A1)', 'café'],
      ]),
    ).toBe('\uFEFF"a,b","di ""hola"""\r\n\'=SUM(A1),café\r\n');
  });
});
