import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { SpacePanel } from '.';

const doc = (id: string, title: string) => ({
  id,
  title,
  slug: title.toLowerCase().replace(/\s+/g, '-'),
  kind: 'page',
  space: 'ing',
  icon: null,
  parent_id: null,
  metadata: { owner: '@monica' },
  version: 1,
  created_at: '2026-12-01T10:00:00Z',
  updated_at: '2026-12-18T10:00:00Z',
  published_at: null,
});

function setup(groups: Record<string, unknown[]>, more = false) {
  mockFetch({
    'GET /api/v1/folio/nodes': (request) => {
      const q = new URL(request.url).searchParams.get('q') ?? '';
      const key = Object.keys(groups).find((k) => q.includes(k)) ?? '';
      return { status: 200, body: { items: groups[key] ?? [], next_cursor: more ? 'x' : null } };
    },
    'GET /api/v1/folio/spaces/ing/overview': {
      status: 200,
      body: {
        pages: 3,
        folders: 0,
        everyone_role: null,
        sections: [],
        participants: [
          { handle: 'monica', name: 'Mónica', kind: 'human', role: 'admin' },
          { handle: 'lector', name: 'Lector', kind: 'human', role: 'reader' },
        ],
      },
    },
  });
  renderWithProviders(<SpacePanel space="ing" />);
}

describe('SpacePanel', () => {
  it('counts each state and lists what needs attention, in review first', async () => {
    setup({
      in_review: [doc('a', 'Guía de pagos')],
      outdated: [doc('b', 'Decisión vieja')],
      draft: [doc('c', 'Borrador de envíos')],
      'IN (published': [doc('d', 'Publicada')],
    });
    const table = await screen.findByRole('table');
    const rows = await within(table).findAllByRole('row');
    expect(rows.slice(1).map((r) => within(r).getAllByRole('cell')[0]!.textContent)).toEqual([
      'Guía de pagos',
      'Decisión vieja',
      'Borrador de envíos',
    ]);
    expect(within(rows[1]!).getByRole('link', { name: 'Review' })).toHaveAttribute(
      'href',
      '/folio/p/a-gu%C3%ADa-de-pagos',
    );
    expect(screen.getByText('waiting for your approval').previousSibling).toHaveTextContent('1');
    expect(screen.getByText('published').previousSibling).toHaveTextContent('1');
    expect(within(rows[1]!).getByText('@monica')).toBeInTheDocument();
  });

  it('says so when everything is up to date, and lists who writes but not readers', async () => {
    setup({ 'IN (published': [doc('d', 'Publicada')] });
    expect(await screen.findByText('Everything is published and up to date.')).toBeInTheDocument();
    expect(screen.getByText('Mónica')).toBeInTheDocument();
    expect(screen.queryByText('Lector')).not.toBeInTheDocument();
  });

  it('shows a plus when there are more pages than it fetched', async () => {
    setup({ draft: [doc('c', 'Borrador')] }, true);
    expect(await screen.findByText('1+')).toBeInTheDocument();
    expect(screen.getByText('drafts in progress').previousSibling).toHaveTextContent('1+');
  });
});
