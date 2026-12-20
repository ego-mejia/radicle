import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import {
  makeClient,
  ME,
  mockFetch,
  renderWithProviders,
} from '../../../../test/renderWithProviders';
import { PromptReview } from '.';

const v = (number: number, status: string, body: string) => ({
  number,
  status,
  body,
  note: '',
  proposed_by: 'bolt',
  created_at: '2026-12-20T09:00:00Z',
});

describe('PromptReview', () => {
  it('shows what changes against the prompt in use and rejects with C', async () => {
    const calls = mockFetch({
      'GET /api/v1/agents/bolt/prompt-versions': {
        status: 200,
        body: [v(2, 'proposed', 'Be brief.\nRun the tests.'), v(1, 'approved', 'Be brief.')],
      },
      'POST /api/v1/agents/bolt/prompt-versions/2/reject': {
        status: 200,
        body: v(2, 'rejected', ''),
      },
    });
    renderWithProviders(
      <PromptReview handle="bolt" number={2} name="Bolt" />,
      makeClient({ ...ME, is_instance_admin: true }),
    );
    expect(await screen.findByText('Changes against v1, the one in use')).toBeInTheDocument();
    expect(screen.getByText('Run the tests.')).toBeInTheDocument();
    await userEvent.keyboard('c');
    expect(await screen.findByText('Rejected.')).toBeInTheDocument();
    expect(calls.some((c) => c.path.endsWith('/2/reject'))).toBe(true);
  });
});
