import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import {
  makeClient,
  ME,
  mockFetch,
  renderWithProviders,
} from '../../../../test/renderWithProviders';
import { EvalCases } from '.';

const result = (version: number, passed: boolean) => ({
  version,
  passed,
  output: passed ? 'Ran the tests' : 'Asked for review',
  ran_at: '2026-12-20T09:00:00Z',
});
const CASES = [
  {
    id: 'c1',
    name: 'Tests fail',
    input: 'PA-4: two tests fail',
    expected: 'Fixes them first',
    created_at: '2026-12-19T09:00:00Z',
    results: [result(2, true), result(1, false)],
  },
  {
    id: 'c2',
    name: 'Clear ticket',
    input: 'PA-5',
    expected: '',
    created_at: '2026-12-19T10:00:00Z',
    results: [result(1, true)],
  },
];

describe('EvalCases', () => {
  it('compares the version in use with the proposal case by case', async () => {
    mockFetch({ 'GET /api/v1/agents/bolt/eval-cases': { status: 200, body: CASES } });
    renderWithProviders(<EvalCases handle="bolt" versions={[1, 2]} />);
    expect(await screen.findByText('Tests fail')).toBeInTheDocument();
    expect(screen.getAllByText('1 of 2 pass')).toHaveLength(2);
    const rows = screen.getAllByRole('row');
    expect(within(rows[1]!).getByLabelText('Fails')).toBeInTheDocument();
    expect(within(rows[1]!).getByLabelText('Passes')).toBeInTheDocument();
    expect(within(rows[2]!).getByText('—')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'New case' })).not.toBeInTheDocument();
  });

  it('lets an admin add a case and shows why it was refused', async () => {
    const calls = mockFetch({
      'GET /api/v1/agents/bolt/eval-cases': { status: 200, body: [] },
      'POST /api/v1/agents/bolt/eval-cases': {
        status: 422,
        body: { type: 'x/invalid_eval_case', title: 'An eval case needs a name and an input.' },
      },
    });
    renderWithProviders(
      <EvalCases handle="bolt" versions={[1]} />,
      makeClient({ ...ME, is_instance_admin: true }),
    );
    expect(await screen.findByText(/No test cases yet/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'New case' }));
    await userEvent.type(screen.getByLabelText('Name, e.g. Tests fail'), 'Tests fail');
    await userEvent.click(screen.getByRole('button', { name: 'Add case' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
      name: 'Tests fail',
      input: '',
      expected: '',
    });
  });
});
