import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n from '../../../../i18n';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { TrashList } from '.';

const trashed = (id: string, title: string, into: string | null) => ({
  id,
  kind: 'page',
  title,
  slug: id,
  icon: null,
  status: 'published',
  deleted_at: '2026-12-24T10:00:00Z',
  deleted_by: 'monica',
  merged_into: into && { id: 'x', kind: 'page', title: into, slug: 'x', icon: null, status: null },
});

describe('TrashList', () => {
  beforeEach(() => i18n.changeLanguage('en'));

  it('puts a page back, and says where a merged one went', async () => {
    const items = [trashed('t1', 'test', null), trashed('t2', 'Docker guide', 'Docker rules')];
    const calls = mockFetch({
      'GET /api/v1/folio/spaces/ops/trash': { status: 200, body: { items } },
      'POST /api/v1/folio/nodes/t1/restore': { status: 200, body: { id: 't1', title: 'test' } },
    });
    renderWithProviders(<TrashList space="ops" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Trash (2)' }));
    expect(screen.getByText(/By @monica/)).toBeInTheDocument();
    expect(screen.getByText(/Docker rules/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Restore test' }));
    expect(await screen.findByText('“test” is back')).toBeInTheDocument();
    expect(calls.some((c) => c.path.endsWith('/nodes/t1/restore'))).toBe(true);
  });
});
