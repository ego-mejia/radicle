import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n from '../../../../i18n';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { p, t } from '../DocContent/testDoc';
import { change, PLAN } from './testPlan';
import { CleanupChanges } from '.';

describe('CleanupChanges', () => {
  beforeEach(() => i18n.changeLanguage('en'));

  it('shows what a merge writes when you ask for it', async () => {
    const calls = mockFetch({
      'GET /api/v1/folio/cleanups/plan1/changes/0': {
        status: 200,
        body: {
          blocks: [{ op: 'added', block: p(t('If it fails')) }],
        },
      },
    });
    renderWithProviders(<CleanupChanges plan={PLAN} picked={new Set([0])} onToggle={() => {}} />);
    const more = await screen.findByRole('button', { name: /Docker rules/ });
    expect(calls).toHaveLength(0);
    await userEvent.click(more);
    expect(await screen.findByText('If it fails')).toBeInTheDocument();
    expect(more).toHaveAttribute('aria-expanded', 'true');
  });

  it('says what happened to each one, and why one could not be done', async () => {
    mockFetch({});
    const changes = [
      change('trash', { id: 'c', title: 'test' }, { state: 'applied' }),
      change('move', { id: 'd', title: 'Prices' }, { state: 'failed', error: 'It was moved' }),
      change('archive', { id: 'e', title: 'Ideas' }, { state: 'skipped' }),
    ];
    renderWithProviders(<CleanupChanges plan={{ ...PLAN, status: 'applied', changes }} />);
    expect(await screen.findByText('It was moved')).toBeInTheDocument();
    expect(screen.getByText('Left as it was')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'test' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Ideas' })).toHaveAttribute('href', '/folio/p/e-e');
  });
});
