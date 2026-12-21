import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { FolioDoc, FolioSpace } from '../../../../services/api/folio';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { FolioHomeView, RECENT_RQL } from '.';

const space = (key: string, name: string, kind: FolioSpace['kind'] = 'team'): FolioSpace => ({
  id: `s-${key}`,
  key,
  name,
  kind,
  description: `${name} docs`,
  icon: null,
  cover_asset_id: null,
  created_at: '2026-12-01T00:00:00Z',
  ai_enabled: true,
  permissions: ['read'],
  show_readers: false,
  verify_days: 90,
});

const doc = (
  id: string,
  title: string,
  spaceKey: string,
  more: Partial<FolioDoc> = {},
): FolioDoc => ({
  id,
  title,
  slug: title.toLowerCase().replace(/\s+/g, '-'),
  kind: 'page',
  space: spaceKey,
  status: 'published',
  icon: null,
  parent_id: null,
  metadata: null,
  version: 1,
  published_at: '2026-12-20T10:00:00Z',
  created_at: '2026-12-20T10:00:00Z',
  updated_at: new Date(Date.now() - 2 * 3600_000).toISOString(),
  ...more,
});

const SPACES = [space('ops', 'Operations'), space('api', 'API'), space('me', 'Mónica', 'personal')];

function mock(spaces: FolioSpace[], docs: FolioDoc[]) {
  return mockFetch({
    'GET /api/v1/folio/spaces': { status: 200, body: { items: spaces } },
    'GET /api/v1/folio/nodes': { status: 200, body: { items: docs, next_cursor: null } },
  });
}

describe('FolioHomeView', () => {
  it('lists the team projects and the docs that changed last', async () => {
    const calls = mock(SPACES, [
      doc('n1', 'Deploy runbook', 'ops', { status: 'in_review' }),
      doc('n2', 'Webhooks', 'api', { kind: 'live_doc', status: 'draft' }),
    ]);
    renderWithProviders(<FolioHomeView />);

    const projects = await screen.findByRole('region', { name: 'Projects' });
    expect(within(projects).getByRole('link', { name: /Operations/ })).toHaveAttribute(
      'href',
      '/folio/s/ops',
    );
    expect(within(projects).getByRole('link', { name: /API/ })).toBeInTheDocument();
    // A personal space isn't a project.
    expect(within(projects).queryByRole('link', { name: /Mónica/ })).not.toBeInTheDocument();
    expect(screen.getByText('2 projects')).toBeInTheDocument();

    const rows = within(screen.getByRole('region', { name: 'Recently changed' })).getAllByRole(
      'row',
    );
    expect(rows).toHaveLength(3); // header + 2 docs
    expect(within(rows[1]!).getByRole('link', { name: 'Deploy runbook' })).toHaveAttribute(
      'href',
      '/folio/p/n1-deploy-runbook',
    );
    expect(rows[1]).toHaveTextContent('Operations');
    expect(rows[1]).toHaveTextContent('In review');
    expect(rows[1]).toHaveTextContent('2 hours ago');
    expect(rows[2]).toHaveTextContent('API');
    expect(rows[2]).toHaveTextContent('Draft');

    const query = calls.find((c) => c.path.startsWith('/api/v1/folio/nodes'));
    expect(new URLSearchParams(query!.path.split('?')[1]).get('q')).toBe(RECENT_RQL);
  });

  it('says so when there are no projects and no docs', async () => {
    mock([space('me', 'Mónica', 'personal')], []);
    renderWithProviders(<FolioHomeView />);
    expect(await screen.findByText('No projects yet.')).toBeInTheDocument();
    expect(screen.getByText('Docs is waiting for its first doc')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });
});
