import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '../../../../i18n';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { CleanupDialog } from '.';

const SPACE = { key: 'ops', name: 'Operations' };
const PATH = 'GET /api/v1/folio/spaces/ops/cleanup-scan';

describe('CleanupDialog', () => {
  beforeEach(() => i18n.changeLanguage('en'));

  it('says what it costs before you copy the prompt', async () => {
    const estimate = { minutes: 2, minutes_max: 4, tokens: 28000, tokens_max: 32000 };
    mockFetch({
      [PATH]: { status: 200, body: { space: 'ops', pages: 16, flagged: 11, estimate, items: [] } },
    });
    const close = vi.fn();
    const user = userEvent.setup();
    renderWithProviders(<CleanupDialog space={SPACE} onClose={close} />);
    expect(await screen.findByText('16')).toBeInTheDocument();
    expect(screen.getByText('~2 min')).toBeInTheDocument();
    expect(screen.getByText(/28/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Copy the prompt' }));
    expect(await screen.findByText('Copied. Paste it in your Claude.')).toBeInTheDocument();
    expect(await navigator.clipboard.readText()).toContain('(key ops)');
    expect(close).toHaveBeenCalled();
  });

  it('says why it could not look at the space', async () => {
    mockFetch({ [PATH]: { status: 403, body: { status: 403, detail: 'No access', errors: [] } } });
    renderWithProviders(<CleanupDialog space={SPACE} onClose={() => {}} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('No access');
    expect(screen.getByRole('button', { name: 'Copy the prompt' })).toBeDisabled();
  });
});
