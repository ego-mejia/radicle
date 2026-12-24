import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { GlossaryAdmin } from '.';

const term = (id: string, name: string, status: string) => ({
  id,
  term: name,
  aliases: [],
  definition: `${name} es parte de Radicle.`,
  status,
  source: null,
  updated_at: '2026-10-21T10:00:00Z',
});

describe('GlossaryAdmin', () => {
  it('approves suggestions and adds a term by hand', async () => {
    let suggested = [term('s1', 'Docket', 'suggested')];
    const calls = mockFetch({
      'GET /api/v1/folio/glossary': (req) =>
        new URL(req.url).searchParams.get('status') === 'suggested'
          ? { status: 200, body: { items: suggested } }
          : { status: 200, body: { items: [term('a1', 'Folio', 'approved')] } },
      'PATCH /api/v1/folio/glossary/s1': () => {
        suggested = [];
        return { status: 200, body: term('s1', 'Docket', 'approved') };
      },
      'POST /api/v1/folio/glossary': (_r, body) => ({
        status: 201,
        body: { ...term('a2', 'MCP', 'approved'), ...(body as object) },
      }),
    });
    renderWithProviders(<GlossaryAdmin />);
    expect(await screen.findByText('Folio es parte de Radicle.')).toBeInTheDocument();
    await userEvent.click(await screen.findByRole('button', { name: 'Approve Docket' }));
    await waitFor(() => expect(screen.getByText('No suggestions waiting.')).toBeInTheDocument());
    expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({ status: 'approved' });
    expect(screen.getByText(/with the build_glossary prompt/)).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText('Term'), 'MCP');
    await userEvent.type(screen.getByLabelText(/^Aliases/), 'protocolo, model context');
    await userEvent.type(screen.getByLabelText('Definition'), 'Cómo se conectan los agentes.');
    await userEvent.click(screen.getByRole('button', { name: 'Add term' }));
    expect(await screen.findByText('Term added')).toBeInTheDocument();
    expect(
      calls.find((c) => c.method === 'POST' && c.path === '/api/v1/folio/glossary')?.body,
    ).toEqual({
      term: 'MCP',
      definition: 'Cómo se conectan los agentes.',
      aliases: ['protocolo', 'model context'],
    });
  });

  it('shows the API error when approving fails', async () => {
    mockFetch({
      'GET /api/v1/folio/glossary': (req) =>
        new URL(req.url).searchParams.get('status') === 'suggested'
          ? { status: 200, body: { items: [term('s1', 'Docket', 'suggested')] } }
          : { status: 200, body: { items: [] } },
      'PATCH /api/v1/folio/glossary/s1': {
        status: 403,
        body: { status: 403, detail: 'Only Docs admins approve terms', errors: [] },
      },
    });
    renderWithProviders(<GlossaryAdmin />);
    await userEvent.click(await screen.findByRole('button', { name: 'Approve Docket' }));
    expect(await screen.findByText('Only Docs admins approve terms')).toBeInTheDocument();
  });
});
