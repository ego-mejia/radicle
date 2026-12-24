import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { PromptsView } from '.';

const agent = (handle: string, pending: number) => ({
  handle,
  display_name: handle[0]!.toUpperCase() + handle.slice(1),
  color: '#F0A33A',
  prompt_in_use: 1,
  prompts_pending: pending,
});
const v = (number: number, status: string, body: string) => ({
  number,
  status,
  body,
  note: '',
  proposed_by: 'radi',
  created_at: '2026-12-20T09:00:00Z',
});

describe('PromptsView', () => {
  it('opens the agent with a proposal and shows it against the prompt in use', async () => {
    mockFetch({
      'GET /api/v1/agents': { status: 200, body: [agent('lupa', 0), agent('bolt', 1)] },
      'GET /api/v1/agents/bolt/prompt-versions': {
        status: 200,
        body: [v(2, 'proposed', 'Be brief.\nRun the tests.'), v(1, 'approved', 'Be brief.')],
      },
    });
    renderWithProviders(<PromptsView />);
    expect(await screen.findByText("Bolt's prompt · v2")).toBeInTheDocument();
    const picks = screen.getByRole('navigation', { name: 'Agents' });
    expect(within(picks).getByRole('link', { name: /Bolt/ })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByLabelText('Has a proposal')).toBeInTheDocument();
  });

  it('says when an agent has nothing proposed', async () => {
    mockFetch({
      'GET /api/v1/agents': { status: 200, body: [agent('lupa', 0)] },
      'GET /api/v1/agents/lupa/prompt-versions': {
        status: 200,
        body: [v(1, 'approved', 'Review.')],
      },
    });
    renderWithProviders(<PromptsView />);
    expect(
      await screen.findByText('Lupa uses prompt v1 and has no version proposed.'),
    ).toBeInTheDocument();
    const share = screen.getByRole('link', { name: 'Share' });
    expect(share).toHaveAttribute('href', '/api/v1/agents/lupa/prompt/bundle');
  });
});
