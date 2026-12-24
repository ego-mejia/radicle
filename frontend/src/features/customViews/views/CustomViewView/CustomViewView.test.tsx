import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { composed, SAVED, SPEC, SUMMARY } from '../../test/fixtures';
import { CustomViewView } from '.';

vi.mock('@tanstack/react-router', async (original) => ({
  ...(await original<typeof import('@tanstack/react-router')>()),
  useParams: () => ({ id: 'v1' }),
}));

const GET = 'GET /api/v1/views/v1';
const COMPOSE = 'POST /api/v1/views/compose';
const draw = (_: Request, body: unknown) => ({ status: 200, body: composed(body) });

function setup(handlers: Parameters<typeof mockFetch>[0] = {}, view = SAVED) {
  const calls = mockFetch({ [GET]: { status: 200, body: view }, [COMPOSE]: draw, ...handlers });
  renderWithProviders(<CustomViewView />);
  const sent = (method: string, path: string) =>
    calls.filter((c) => c.method === method && c.path.startsWith(path)).at(-1)?.body;
  return { user: userEvent.setup(), calls, sent };
}

describe('CustomViewView', () => {
  it('shows the month without changing what is saved', async () => {
    const { user, sent } = setup();
    expect(await screen.findByText('Ship the search')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Month' }));
    expect(await screen.findByText('Nov 27 to Dec 24')).toBeInTheDocument();
    expect(sent('POST', '/api/v1/views/compose')).toMatchObject({ range: 'month', blocks: SPEC });
    expect(screen.queryByText(/changes that aren't saved/)).not.toBeInTheDocument();
  });

  it('saves the blocks you changed, or drops them', async () => {
    const { user, sent } = setup({ 'PATCH /api/v1/views/v1': { status: 200, body: SAVED } });
    await user.click(await screen.findByRole('button', { name: 'Change its blocks' }));
    await user.click(screen.getByRole('button', { name: 'Take out Late' }));
    expect(await screen.findByText("You have changes that aren't saved.")).toBeInTheDocument();
    expect(screen.getByText('drawn tiles')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Discard' }));
    expect(await screen.findByText('Ship the search')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Take out Late' }));
    await user.click(await screen.findByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('View saved.')).toBeInTheDocument();
    expect(sent('PATCH', '/api/v1/views/v1')).toEqual({ blocks: [SPEC[0], SPEC[2]] });
  });

  it('keeps the view as it was when Radicle cannot work out a change', async () => {
    const detail = "blocks.1.query: Unknown field 'state'.";
    const { user } = setup({
      [COMPOSE]: { status: 422, body: { status: 422, detail, errors: [] } },
    });
    await user.click(await screen.findByRole('button', { name: 'Change its blocks' }));
    await user.click(screen.getByRole('button', { name: 'Take out Late' }));
    expect(await screen.findByRole('alert')).toHaveTextContent("Unknown field 'state'.");
    expect(screen.getByText('Ship the search')).toBeInTheDocument();
    expect(screen.queryByText(/changes that aren't saved/)).not.toBeInTheDocument();
  });

  it('renames it, shares it with a project and deletes it after asking', async () => {
    const shared = [{ kind: 'project' as const, name: 'PA', label: 'ProyectoA' }];
    const { user, sent, calls } = setup({
      'PATCH /api/v1/views/v1': { status: 200, body: SAVED },
      'PUT /api/v1/views/v1/shares': { status: 200, body: { ...SUMMARY, shared_with: shared } },
      'DELETE /api/v1/views/v1': { status: 200, body: null },
      'GET /api/v1/projects': { status: 200, body: { items: [{ key: 'PA', name: 'ProyectoA' }] } },
      'GET /api/v1/planning/people': {
        status: 200,
        body: { people: [{ handle: 'monica', display_name: 'Mónica', kind: 'human' }], groups: [] },
      },
    });
    const choose = async (name: string) => {
      await user.click(await screen.findByRole('button', { name: 'More' }));
      await user.click(await screen.findByRole('menuitem', { name }));
    };
    await choose('Name and tickets');
    const name = screen.getByRole('textbox', { name: 'Name' });
    await user.clear(name);
    await user.type(name, 'My week');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(sent('PATCH', '/api/v1/views/v1')).toEqual({
        title: 'My week',
        description: 'What we closed',
        range: 'week',
        query: 'project = PA',
      }),
    );
    await user.click(await screen.findByRole('button', { name: 'Share' }));
    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByRole('option', { name: 'Mónica' });
    await user.selectOptions(within(dialog).getByRole('combobox'), 'project:PA');
    await user.click(within(dialog).getByRole('button', { name: 'Add' }));
    expect(await within(dialog).findByText('everyone in PA')).toBeInTheDocument();
    expect(sent('PUT', '/api/v1/views/v1/shares')).toEqual({ people: [], projects: ['PA'] });
    await user.click(within(dialog).getByRole('button', { name: 'Done' }));
    await choose('Delete');
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('View deleted.')).toBeInTheDocument();
  });

  it('lets who it is shared with keep a copy, not change it', async () => {
    const view = {
      ...SUMMARY,
      mine: false,
      owner: { handle: 'monica', display_name: 'Mónica', kind: 'human' as const },
    };
    const { user } = setup(
      { 'POST /api/v1/views/v1/copy': { status: 201, body: { ...SAVED, title: 'My progress 2' } } },
      { ...SAVED, view },
    );
    expect(await screen.findByText(/Made by Mónica/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Share' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Change its blocks' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Copy to my views' }));
    expect(await screen.findByText('My progress 2 is now yours to change.')).toBeInTheDocument();
  });

  it('says so when it is gone', async () => {
    setup({ [GET]: { status: 404, body: { status: 404, detail: 'No view.', errors: [] } } });
    expect(await screen.findByText(/doesn't exist, or it wasn't shared/)).toBeInTheDocument();
  });
});
