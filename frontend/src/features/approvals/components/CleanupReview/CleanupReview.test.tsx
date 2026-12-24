import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n from '../../../../i18n';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { change, PLAN } from '../../../folio/components/CleanupChanges/testPlan';
import { CleanupReview } from '.';

const done = (state: 'applied' | 'failed') => ({
  ...PLAN,
  status: 'applied',
  changes: PLAN.changes.map((c, i) => ({ ...c, state: i === 0 ? state : 'applied' })),
});

describe('CleanupReview', () => {
  beforeEach(() => i18n.changeLanguage('en'));

  it('applies only what is left ticked', async () => {
    const calls = mockFetch({
      'POST /api/v1/folio/cleanups/plan1/apply': { status: 200, body: done('applied') },
    });
    renderWithProviders(<CleanupReview item={PLAN} />);
    expect(await screen.findByText('3 changes to tidy Operations')).toBeInTheDocument();
    expect(screen.getByText('Why merge')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('checkbox', { name: /test/ }));
    await userEvent.click(screen.getByRole('button', { name: /Apply 2 ticked/ }));
    expect(await screen.findByText(/^Done: 3 changes/)).toBeInTheDocument();
    expect(calls.find((c) => c.path.endsWith('/apply'))?.body).toEqual({ changes: [0, 2] });
  });

  it('says when something could not be done', async () => {
    mockFetch({
      'POST /api/v1/folio/cleanups/plan1/apply': { status: 200, body: done('failed') },
    });
    renderWithProviders(<CleanupReview item={PLAN} />);
    await userEvent.click(await screen.findByRole('button', { name: /Apply 3 ticked/ }));
    expect(await screen.findByText(/^2 changes made and 1 that couldn't be/)).toBeInTheDocument();
  });

  it('discards the plan, and never picks a page you cannot see', async () => {
    const calls = mockFetch({
      'POST /api/v1/folio/cleanups/plan1/discard': { status: 200, body: PLAN },
    });
    const item = { ...PLAN, changes: [...PLAN.changes, change('trash', null)] };
    renderWithProviders(<CleanupReview item={item} />);
    expect(await screen.findByText("A page you can't see")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Apply 3 ticked/ })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Discard the plan/ }));
    expect(await screen.findByText('Discarded. Nothing changed.')).toBeInTheDocument();
    expect(calls.some((c) => c.path.endsWith('/apply'))).toBe(false);
  });
});
