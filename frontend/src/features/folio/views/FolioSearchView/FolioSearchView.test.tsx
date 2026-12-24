import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { FolioSearchView } from '.';

const HIT = {
  node_id: 'n1',
  title: 'Connect an agent',
  description: 'How to connect an agent over MCP.',
  section: ['Setup', 'Connect it'],
  anchor: 'connect-it',
  url: '/folio/p/n1-connect-an-agent#connect-it',
  snippet: 'Create the **agent** in Admin.',
  space: 'docs',
  doc_type: 'how-to',
  score: 0.03,
  matched_by: ['text', 'semantic'],
};

const SCHEMA = {
  status: 200,
  body: {
    fields: [],
    doc_types: [{ key: 'how-to', name: 'How-to' }],
    audiences: [],
    languages: [{ key: 'es', name: 'Español' }],
  },
};

function stub(search: (r: Request) => { status: number; body: unknown }) {
  return mockFetch({
    'GET /api/v1/folio/spaces': { status: 200, body: { items: [{ key: 'docs', name: 'Docs' }] } },
    'GET /api/v1/folio/metadata-schema': SCHEMA,
    'GET /api/v1/projects': { status: 200, body: { items: [{ key: 'PA', name: 'ProyectoA' }] } },
    'GET /api/v1/folio/search': (r) => search(r),
    'POST /api/v1/folio/analytics/searches/s1/click': { status: 200, body: {} },
  });
}

describe('FolioSearchView', () => {
  it('searches and shows each hit at its section', async () => {
    const calls = stub(() => ({ status: 200, body: { mode: 'hybrid', items: [HIT] } }));
    renderWithProviders(<FolioSearchView />);
    await userEvent.type(await screen.findByRole('searchbox'), 'agent');
    await userEvent.click(screen.getByRole('button', { name: 'Search' }));
    const link = await screen.findByRole('link', { name: 'Connect an agent' });
    expect(link).toHaveAttribute('href', '/folio/p/n1-connect-an-agent#connect-it');
    expect(screen.getByText('docs › Setup › Connect it')).toBeInTheDocument();
    expect(screen.getByText('agent', { selector: 'mark' })).toBeInTheDocument();
    expect(screen.getByText('words')).toBeInTheDocument();
    expect(screen.getByText('meaning')).toBeInTheDocument();
    expect(calls.find((c) => c.path.startsWith('/api/v1/folio/search'))?.path).toContain(
      'q=agent&mode=hybrid',
    );
  });

  it('tells analytics which result the search led to', async () => {
    const calls = stub(() => ({
      status: 200,
      body: { mode: 'hybrid', items: [HIT], search_id: 's1' },
    }));
    renderWithProviders(<FolioSearchView />);
    await userEvent.type(await screen.findByRole('searchbox'), 'agent');
    await userEvent.click(screen.getByRole('button', { name: 'Search' }));
    await userEvent.click(await screen.findByRole('link', { name: 'Connect an agent' }));
    await waitFor(() =>
      expect(calls.find((c) => c.path.endsWith('/click'))?.body).toEqual({ node_id: 'n1' }),
    );
  });

  it('filters and switches mode', async () => {
    const calls = stub(() => ({ status: 200, body: { mode: 'text', items: [] } }));
    renderWithProviders(<FolioSearchView />);
    await userEvent.type(await screen.findByRole('searchbox'), 'deploy');
    await userEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(await screen.findByText('Nothing matches “deploy”.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: 'Words' }));
    await screen.findByRole('option', { name: 'How-to' });
    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: 'Document type' }),
      'how-to',
    );
    await waitFor(() => expect(calls.at(-1)?.path).toMatch(/q=deploy&mode=text.*doc_type=how-to/));
  });

  it('searches by meaning within a project and a date range, with each similarity', async () => {
    const hit = { ...HIT, score: 0.874, matched_by: ['semantic'] };
    const calls = stub(() => ({ status: 200, body: { mode: 'semantic', items: [hit] } }));
    renderWithProviders(<FolioSearchView />, undefined, '/?q=docker&mode=semantic');
    expect(await screen.findByText('similarity 0.87')).toBeInTheDocument();
    expect(screen.getByText(/search_docs tool/)).toBeInTheDocument();
    await screen.findByRole('option', { name: 'PA · ProyectoA' });
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Project' }), 'PA');
    await userEvent.type(screen.getByLabelText('Published from'), '2026-12-01');
    await waitFor(() =>
      expect(calls.at(-1)?.path).toMatch(/mode=semantic.*project=PA.*from=2026-12-01/),
    );
  });

  it('explains when semantic search has no search model', async () => {
    stub(() => ({
      status: 422,
      body: { status: 422, detail: 'Semantic search needs a search model.', errors: [] },
    }));
    renderWithProviders(<FolioSearchView />);
    await userEvent.type(await screen.findByRole('searchbox'), 'x');
    await userEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(await screen.findByText('Semantic search needs a search model.')).toBeInTheDocument();
  });

  it('finds visuals instead of documents', async () => {
    const calls = mockFetch({
      'GET /api/v1/folio/spaces': { status: 200, body: { items: [{ key: 'docs', name: 'Docs' }] } },
      'GET /api/v1/folio/metadata-schema': SCHEMA,
      'GET /api/v1/projects': { status: 200, body: { items: [{ key: 'PA', name: 'ProyectoA' }] } },
      'GET /api/v1/folio/visuals': { status: 200, body: { items: [], kinds: [] } },
    });
    renderWithProviders(<FolioSearchView />, undefined, '/?q=ports&show=visuals');
    expect(await screen.findByText('No visual matches “ports”')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Visuals' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByLabelText('Document type')).not.toBeInTheDocument();
    await screen.findByRole('option', { name: 'PA · ProyectoA' });
    await userEvent.selectOptions(screen.getByLabelText('Project'), 'PA');
    await waitFor(() => expect(calls.at(-1)?.path).toContain('project=PA'));
    expect(calls.some((c) => c.path.startsWith('/api/v1/folio/search'))).toBe(false);
  });
});
