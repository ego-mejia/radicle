import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n from '../../../../i18n';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { HistoryTab } from '.';

const change = (id: number, what: string, rest = {}) => ({
  id,
  at: '2026-12-24T10:00:00Z',
  by: 'monica',
  what,
  skill: null,
  version: null,
  task: null,
  parts: [],
  ...rest,
});

function open(body: object[]) {
  mockFetch({ 'GET /api/v1/agents/rayo/history': { status: 200, body } });
  renderWithProviders(<HistoryTab handle="rayo" />);
}

describe('HistoryTab', () => {
  beforeEach(() => i18n.changeLanguage('en'));

  it('says what changed and who did it', async () => {
    open([
      change(5, 'skill_added', { skill: 'calibrated-estimate' }),
      change(4, 'updated', { parts: ['role', 'mcp_tools'] }),
      change(3, 'prompt_approved', { version: 2 }),
      change(2, 'task_added', { task: 'Review the estimates' }),
      change(1, 'created', { by: null }),
    ]);
    const rows = await screen.findAllByRole('listitem');
    expect(rows.map((r) => r.textContent!.split(' · ')[0])).toEqual([
      'Started loading calibrated-estimate@monica',
      'Changed: role, permissions @monica',
      'Prompt v2 approved @monica',
      'New task: Review the estimates @monica',
      'Created Radicle',
    ]);
    expect(screen.getByRole('link')).toHaveAttribute('href', '/skills/calibrated-estimate');
  });

  it('says when nothing changed', async () => {
    open([]);
    expect(await screen.findByText('Nothing has changed yet.')).toBeVisible();
  });
});
