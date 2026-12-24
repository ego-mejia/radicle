import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n from '../../../../i18n';
import type { EstimateProposal } from '../../../../services/api/estimates';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { EstimateReview } from '.';

const ITEM: EstimateProposal = {
  ticket: 'PA-7',
  title: 'Contract terms',
  from_hours: 8,
  to_hours: 11,
  agent_minutes: 49,
  agent_minutes_max: 108,
  reason: 'In PA, Legal tickets took 1.4 times what is normal (12 closed).',
  status: 'proposed',
  proposed_by: 'rayo',
  created_at: '2026-12-24T09:00:00Z',
};
const DECIDE = 'POST /api/v1/tickets/PA-7/estimate-proposal/decide';

describe('EstimateReview', () => {
  beforeEach(() => i18n.changeLanguage('en'));

  it('shows the change with its reason and applies it', async () => {
    const calls = mockFetch({ [DECIDE]: { status: 200, body: { ...ITEM, status: 'approved' } } });
    renderWithProviders(<EstimateReview item={ITEM} />);
    expect(await screen.findByText(ITEM.reason)).toBeInTheDocument();
    expect(screen.getByText('8 h → 11 h')).toBeInTheDocument();
    expect(screen.getByText('up to 1h 48m')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See the report' })).toHaveAttribute(
      'href',
      '/agents/rayo?tab=work',
    );
    await userEvent.click(screen.getByRole('button', { name: /Change to 11 h/ }));
    expect(await screen.findByText('PA-7 is now at 11 h.')).toBeInTheDocument();
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ approve: true });
  });

  it('keeps the estimate, and says why when it cannot change', async () => {
    const detail = 'The estimate of PA-7 changed after this was proposed.';
    mockFetch({ [DECIDE]: { status: 409, body: { status: 409, detail } } });
    renderWithProviders(<EstimateReview item={ITEM} />);
    await userEvent.click(await screen.findByRole('button', { name: /Keep 8 h/ }));
    expect(await screen.findByText(detail)).toBeInTheDocument();
  });
});
