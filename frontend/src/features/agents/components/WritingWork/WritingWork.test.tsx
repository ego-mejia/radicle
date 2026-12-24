import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n from '../../../../i18n';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { WritingWork } from '.';

const LIST = 'GET /api/v1/corrections';
const SKILLS = 'GET /api/v1/skills';
const estimate = { minutes: 3, minutes_max: 6, tokens: 46000, tokens_max: 92000 };
const correction = (n: number, extra: object = {}) => ({
  id: `ticket:${n}`,
  kind: 'ticket',
  title: `Ticket ${n}`,
  key: `PA-${n}`,
  link: `/t/PA-${n}`,
  by: 'monica',
  at: '2026-12-24T10:00:00Z',
  rewrites: [{ before: 'interface', after: `screen ${n}`, sentence: 'The screen.' }],
  said: null,
  used_in: [],
  left_out: false,
  ...extra,
});
const V1 = {
  number: 1,
  status: 'approved',
  corrections: 0,
  tests_passed: null as number | null,
  tests_total: null as number | null,
};
const setup = (items: object[], ...versions: Partial<typeof V1>[]) => {
  const all = [V1, ...versions.map((v) => ({ ...V1, ...v }))];
  const skill = {
    slug: 'clear-writing',
    name: 'Clear writing',
    approved_version: 1,
    agents: ['pluma'],
  };
  mockFetch({
    [LIST]: { status: 200, body: { total: items.length, items, estimate } },
    [SKILLS]: { status: 200, body: [skill] },
    [`${SKILLS}/clear-writing`]: {
      status: 200,
      body: { ...skill, latest: all.at(-1), versions: all },
    },
  });
};

describe('WritingWork', () => {
  beforeEach(() => i18n.changeLanguage('en'));

  it('shows what people corrected: other words, words out and what they said', async () => {
    setup([
      correction(1),
      correction(2, { rewrites: [{ before: 'Kind regards', after: '', sentence: '' }] }),
      correction(3, { kind: 'review', key: null, title: 'Week 12', rewrites: [], said: 'Shorter' }),
    ]);
    renderWithProviders(<WritingWork />);
    expect(await screen.findByText('screen 1')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'PA-1' })).toHaveAttribute('href', '/t/PA-1');
    expect(screen.getByLabelText('Took out')).toBeInTheDocument();
    expect(screen.getByText('Shorter')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Week 12' })).toBeInTheDocument();
  });

  it('says what it costs before you copy the prompt', async () => {
    const user = userEvent.setup();
    setup(Array.from({ length: 10 }, (_, n) => correction(n)));
    renderWithProviders(<WritingWork />);
    expect(await screen.findByText('and 2 more')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Improve the writing' }));
    expect(await screen.findByText('corrections to read')).toBeInTheDocument();
    expect(screen.getByText('~3 min')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Copy the prompt' }));
    expect(await navigator.clipboard.readText()).toContain('get_prompt("pluma")');
  });

  it('sends you to the version that waits', async () => {
    setup([correction(1)], {
      number: 2,
      status: 'in_review',
      corrections: 3,
      tests_passed: 11,
      tests_total: 12,
    });
    renderWithProviders(<WritingWork />);
    const text = await screen.findByText(/Version 2 of Clear writing waits for you/);
    expect(text).toHaveTextContent('It comes from 3 corrections. It passes 11 of 12 test cases.');
    expect(screen.getByRole('link', { name: 'See it in To approve' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Improve the writing' })).not.toBeInTheDocument();
  });

  it('says how the one in use does, not the one you rejected', async () => {
    setup([correction(1)], { number: 2, status: 'rejected', tests_passed: 11, tests_total: 11 });
    renderWithProviders(<WritingWork />);
    expect(await screen.findByText(/Version 1 of Clear writing/)).not.toHaveTextContent('passes');
    expect(screen.getByRole('button', { name: 'Improve the writing' })).toBeEnabled();
  });

  it('has nothing to learn yet', async () => {
    setup([]);
    renderWithProviders(<WritingWork />);
    expect(await screen.findByText(/None to learn from/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Improve the writing' })).toBeDisabled();
    expect(screen.getByText(/Only Pluma and Pixel load it/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See its rules and who loads it' })).toHaveAttribute(
      'href',
      '/skills/clear-writing',
    );
  });

  it('says why it could not read them', async () => {
    mockFetch({
      [LIST]: { status: 503, body: { status: 503, detail: 'Try later', errors: [] } },
      [SKILLS]: { status: 200, body: [] },
    });
    renderWithProviders(<WritingWork />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Try later');
  });
});
