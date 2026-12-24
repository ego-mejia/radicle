import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { ImportBundle } from '.';

const item = (kind: string, ref: string, action: string, version: number | null, extra = {}) => ({
  kind,
  ref,
  name: ref[0]!.toUpperCase() + ref.slice(1),
  action,
  version,
  new_tasks: 0,
  new_cases: 0,
  ...extra,
});
const plan = (kind: string, items: unknown[], extra = {}) => ({
  kind,
  name: 'Rayo',
  version: 2,
  radicle_version: '0.2.0',
  exported_at: '2026-12-23T18:00:00Z',
  files: ['AGENTS.md', 'agent.json', 'skills/charts/SKILL.md'],
  imported: false,
  items,
  warnings: [],
  ...extra,
});
const file = new File(['PK'], 'rayo.radicle');

describe('ImportBundle', () => {
  it('shows what an agent brings and imports it to To approve', async () => {
    const agent = item('agent', 'rayo', 'create', null, { new_tasks: 2, new_cases: 1 });
    const items = [
      agent,
      item('prompt', 'rayo', 'create', 1),
      item('skill', 'charts', 'unchanged', 3),
    ];
    const warnings = [{ code: 'unknown_tools', items: ['time_travel'] }];
    const calls = mockFetch({
      'POST /api/v1/bundles/preview': { status: 200, body: plan('agent', items, { warnings }) },
      'POST /api/v1/bundles/import': {
        status: 200,
        body: plan('agent', items, { imported: true }),
      },
    });
    const onClose = vi.fn();
    renderWithProviders(<ImportBundle file={file} onClose={onClose} />);

    const list = await screen.findByRole('list', { name: 'What it brings' });
    const rows = within(list).getAllByRole('listitem');
    expect(rows[0]).toHaveTextContent('@rayo · no token yet: create one on its page');
    expect(rows[0]).toHaveTextContent('+2 tasks · +1 eval cases');
    expect(rows[1]).toHaveTextContent('v1 goes to To approve');
    expect(rows[2]).toHaveTextContent('charts · same as v3');
    expect(rows[2]).toHaveTextContent('Already here');
    expect(screen.getByText('Agent · v2 · made with Radicle 0.2.0')).toBeInTheDocument();
    expect(screen.getByText(/the agent won't get them: time_travel/)).toBeInTheDocument();
    expect(screen.getByText('3 files')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Import' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(calls.some((c) => c.method === 'POST' && c.path === '/api/v1/bundles/import')).toBe(
      true,
    );
  });

  it.each([
    ['view', 'Views'],
    ['tour', 'Help'],
  ])('takes a %s to your %s, with nothing to approve', async (kind, place) => {
    const body = plan(kind, [item(kind, 'my-week', 'create', null)], { version: null });
    const calls = mockFetch({
      'POST /api/v1/bundles/preview': { status: 200, body },
      'POST /api/v1/bundles/import': { status: 200, body: { ...body, imported: true } },
    });
    renderWithProviders(<ImportBundle file={file} onClose={vi.fn()} />);
    const row = within(await screen.findByRole('list', { name: 'What it brings' }));
    expect(row.getByRole('listitem')).toHaveTextContent('My-week' + 'It arrives as yours');
    expect(screen.queryByText(/importing approves nothing/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Import' }));
    expect(await screen.findByText(`Rayo is in ${place}`)).toBeInTheDocument();
    expect(calls.some((c) => c.path === '/api/v1/bundles/import')).toBe(true);
  });

  it('lets a prompt go to another agent when its own is not here', async () => {
    let previews = 0;
    const calls = mockFetch({
      'POST /api/v1/bundles/preview': () =>
        ++previews > 1
          ? { status: 200, body: plan('prompt', [item('prompt', 'lupa', 'create', 1)]) }
          : {
              status: 404,
              body: {
                type: 'https://radicle.dev/problems/agent_not_found',
                status: 404,
                detail: 'No agent @bolt here to take this prompt.',
                errors: [],
              },
            },
      'GET /api/v1/agents': {
        status: 200,
        body: [{ handle: 'lupa', display_name: 'Lupa', color: null }],
      },
    });
    renderWithProviders(<ImportBundle file={file} onClose={() => {}} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('No agent @bolt here');
    expect(screen.getByRole('button', { name: 'Import' })).toBeDisabled();
    await userEvent.selectOptions(await screen.findByLabelText('For the agent'), 'lupa');
    expect(await screen.findByText('@lupa · v1 goes to To approve')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Import' })).toBeEnabled();
    expect(calls.filter((c) => c.path === '/api/v1/bundles/preview')).toHaveLength(2);
  });

  it('says when everything is already here', async () => {
    mockFetch({
      'POST /api/v1/bundles/preview': {
        status: 200,
        body: plan('skill', [item('skill', 'charts', 'unchanged', 1)]),
      },
    });
    renderWithProviders(<ImportBundle file={file} onClose={() => {}} />);
    expect(await screen.findByRole('button', { name: 'Nothing new' })).toBeDisabled();
  });
});
