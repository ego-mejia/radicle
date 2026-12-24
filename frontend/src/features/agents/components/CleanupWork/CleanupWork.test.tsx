import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n from '../../../../i18n';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { PLAN } from '../../../folio/components/CleanupChanges/testPlan';
import { CleanupWork } from '.';

const spaces = (...permissions: string[]) => ({
  status: 200,
  body: { items: [{ key: 'ops', name: 'Operations', permissions }] },
});

describe('CleanupWork', () => {
  beforeEach(() => i18n.changeLanguage('en'));

  it('undoes a plan that was applied', async () => {
    const applied = { ...PLAN, status: 'applied', decided_by: 'monica' };
    const calls = mockFetch({
      'GET /api/v1/folio/spaces': spaces('view', 'create'),
      'GET /api/v1/folio/cleanups': { status: 200, body: { items: [applied] } },
      'POST /api/v1/folio/cleanups/plan1/undo': {
        status: 200,
        body: { ...applied, status: 'undone' },
      },
    });
    renderWithProviders(<CleanupWork />);
    expect(await screen.findByText('Two guides say the same')).toBeInTheDocument();
    expect(calls.at(-1)?.path).toContain('space=ops');
    await userEvent.click(screen.getByRole('button', { name: 'Undo the plan' }));
    expect(await screen.findByText(/Everything is back as it was/)).toBeInTheDocument();
  });

  it('says when something could not be put back', async () => {
    const changes = PLAN.changes.map((c, i) => ({
      ...c,
      state: i ? 'undone' : 'applied',
      error: i ? null : 'Someone changed it after',
    }));
    const applied = { ...PLAN, status: 'applied' };
    mockFetch({
      'GET /api/v1/folio/spaces': spaces('view', 'create'),
      'GET /api/v1/folio/cleanups': { status: 200, body: { items: [applied] } },
      'POST /api/v1/folio/cleanups/plan1/undo': {
        status: 200,
        body: { ...applied, status: 'undone', changes },
      },
    });
    renderWithProviders(<CleanupWork />);
    await userEvent.click(await screen.findByRole('button', { name: 'Undo the plan' }));
    expect(await screen.findByText(/^Undone, except 1 change/)).toBeInTheDocument();
  });

  it('asks for a review when there are no plans yet', async () => {
    mockFetch({
      'GET /api/v1/folio/spaces': spaces('view', 'create'),
      'GET /api/v1/folio/cleanups': { status: 200, body: { items: [] } },
      'GET /api/v1/folio/spaces/ops/cleanup-scan': {
        status: 200,
        body: {
          space: 'ops',
          pages: 1,
          flagged: 1,
          estimate: { minutes: 1, minutes_max: 2, tokens: 21000, tokens_max: 21000 },
          items: [],
        },
      },
    });
    renderWithProviders(<CleanupWork />);
    expect(await screen.findByText('No plans for Operations yet')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Review Operations' }));
    expect(await screen.findByRole('button', { name: 'Copy the prompt' })).toBeInTheDocument();
  });

  it('needs a space you can write in', async () => {
    mockFetch({ 'GET /api/v1/folio/spaces': spaces('view') });
    renderWithProviders(<CleanupWork />);
    expect(
      await screen.findByText(/You need to be able to write in a Docs space/),
    ).toBeInTheDocument();
  });
});
