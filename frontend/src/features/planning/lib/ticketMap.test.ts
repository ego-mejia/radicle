import { describe, expect, it } from 'vitest';
import { planned, wavesOfPlan } from '../test/fixtures';
import { arrows, CARD_H, columnX, HEAD, layout, waveAt } from './ticketMap';
import { newRow, parsePlan, wavesOf } from './plan';

const plan = wavesOfPlan([
  [planned('PA-1', { status: { name: 'Done', category: 'done' } }), planned('PA-2')],
  [planned('PA-3', { blocked_by: ['PA-2'] }), planned('PA-4', { blocked_by: ['PA-1'] })],
]);

describe('the map of tickets', () => {
  it('puts a wave per column, and each ticket near who it waits for', () => {
    const { spots, columns, height } = layout(plan);
    expect(columns.map((c) => [c.wave, c.count, c.x])).toEqual([
      [1, 2, 0],
      [2, 2, columnX(2)],
    ]);
    // PA-4 waits for the first one, so it goes over PA-3.
    expect(spots.get('PA-4')!.y).toBe(HEAD);
    expect(spots.get('PA-3')!.y).toBeGreaterThan(HEAD + CARD_H);
    expect(height).toBeGreaterThan(spots.get('PA-3')!.y);
  });

  it('keeps an empty wave in the middle', () => {
    const [first, second] = plan.waves;
    const { columns } = layout({ waves: [first!, { ...second!, wave: 3 }] });
    expect(columns.map((c) => c.count)).toEqual([2, 0, 2]);
  });

  it('knows the wave under a point', () => {
    expect([waveAt(-500, 3), waveAt(10, 3), waveAt(columnX(2) + 5, 3), waveAt(9999, 3)]).toEqual([
      1, 1, 2, 3,
    ]);
  });

  it('says what each arrow means', () => {
    const { spots } = layout(plan);
    const link = (source: string, target: string) => ({ id: source + target, source, target });
    const found = arrows(
      [
        link('PA-1', 'PA-4'),
        link('PA-2', 'PA-3'),
        link('PA-3', 'PA-4'),
        link('PA-3', 'PA-2'),
        link('PA-9', 'PA-2'),
      ],
      spots,
    );
    expect(found.map((a) => a.state)).toEqual(['done', 'waiting', 'early', 'early']);
  });
});

describe('an arrow over a wave', () => {
  it('goes between the rows, where no card hides it', () => {
    const long = wavesOfPlan([
      [planned('PA-1')],
      [planned('PA-2', { blocked_by: ['PA-1'] })],
      [planned('PA-3', { blocked_by: ['PA-1'] })],
    ]);
    const { spots } = layout(long);
    const [, far] = arrows(long.links, spots);
    const middle = spots.get('PA-2')!;
    expect(far!.at.x).toBe(middle.x + middle.w / 2);
    expect(far!.at.y).toBeGreaterThan(middle.y + middle.h);
  });
});

describe('a pasted plan', () => {
  it('reads a ticket per line, with what goes together and its checklist', () => {
    const text = [
      '## First',
      '- [ ] Save the theme',
      '  - on the server',
      '  - on the phone',
      '2. Check the theme',
      '',
      '* Take it out of Docs',
      '-   ',
    ].join('\n');
    expect(parsePlan(text)).toEqual([
      {
        title: 'Save the theme',
        description: '- [ ] on the server\n- [ ] on the phone',
        parallel: false,
      },
      { title: 'Check the theme', description: '', parallel: true },
      { title: 'Take it out of Docs', description: '', parallel: false },
    ]);
    expect(parsePlan('  \n')).toEqual([]);
  });

  it('counts the waves from where the first ones go', () => {
    const rows = [true, true, false, false, true].map((parallel) => newRow({ parallel }));
    expect(wavesOf(rows, 3)).toEqual([3, 3, 4, 5, 5]);
  });
});
