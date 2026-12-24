import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '../../../../i18n';
import type { TeamRule } from '../../../../services/api/folioRules';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { RulesWork } from '.';

const LIST = 'GET /api/v1/folio/rules';
const rule = (id: string, more: Partial<TeamRule> = {}): TeamRule => ({
  node: { id, slug: id, title: id, kind: 'page', icon: null, status: 'published' },
  space: 'eng',
  project: 'PA',
  title: `Pattern ${id}`,
  rule: 'Test day and night.\nIn Docs and Tickets.',
  why: 'Two copies.',
  check: 'An end-to-end test.',
  cases: [
    { key: 'PA-1', what: 'the menu', title: 'Night', status: 'Done' },
    { key: 'PA-2', what: '', title: null, status: null },
  ],
  submission_id: null,
  updated_at: '2026-12-24T10:00:00Z',
  ...more,
});
const setup = (body: { items: TeamRule[]; waiting: TeamRule[] }) => {
  mockFetch({ [LIST]: { status: 200, body } });
  renderWithProviders(<RulesWork project="PA" picker={<label>Project</label>} />);
};

describe('RulesWork', () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  beforeEach(async () => {
    writeText.mockClear();
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    await i18n.changeLanguage('en');
  });

  it('shows what waits first, and copies only the approved ones', async () => {
    setup({ items: [rule('a')], waiting: [rule('b', { submission_id: 's1' })] });
    const names = (await screen.findAllByRole('heading')).map((h) => h.textContent);
    expect(names).toEqual(['Pattern b', 'Pattern a']);
    expect(screen.getAllByText('2 times')).toHaveLength(2);
    expect(screen.getByRole('link', { name: 'Review it in To approve' })).toBeVisible();
    expect(screen.getAllByRole('link', { name: 'PA-1' })[0]).toHaveAttribute('title', 'the menu');
    await userEvent.click(screen.getByRole('button', { name: 'Copy for CLAUDE.md' }));
    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith(
        '- **Pattern a.** Test day and night. In Docs and Tickets. An end-to-end test. (PA-1, PA-2)',
      ),
    );
  });

  it('says how to start when there are none', async () => {
    setup({ items: [], waiting: [] });
    expect(await screen.findByText('PA has no rules yet')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Copy for CLAUDE.md' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Copy what to ask' }));
    await waitFor(() => expect(writeText.mock.calls[0]?.[0]).toContain('bugs and fixes of PA'));
  });
});
