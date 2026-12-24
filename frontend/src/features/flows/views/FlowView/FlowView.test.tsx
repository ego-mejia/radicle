import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeModeProvider } from '../../../../contexts/ThemeModeContext';
import { ToastProvider } from '../../../../contexts/ToastProvider';
import { flowKeys, type FlowDetail } from '../../../../services/api/flows';
import type { Me } from '../../../../services/api/types';
import { makeClient, ME, mockFetch } from '../../../../test/renderWithProviders';
import { SAVE_AFTER } from '../../hooks/useFlowDraft';
import type { Definition } from '../../lib/definition';
import { agent, detail, line, trigger } from '../../test/fixtures';
import { FlowView } from '.';

const URL = '/api/v1/flows/ship';

/** A server that keeps the flow, so what is saved comes back changed. */
function setup(first: FlowDetail, role = 'admin', me: Me = ME) {
  let kept = first;
  let clock = 1;
  const put = (over: Partial<FlowDetail>) => {
    kept = { ...kept, ...over, updated_at: `2026-12-20T12:00:0${++clock}.000001Z` };
  };
  const calls = mockFetch({
    'GET /api/v1/agents': {
      status: 200,
      body: [agent('agent-backend', 'Bruno', 'Backend'), agent('agent-qa', 'Quina', 'QA')],
    },
    'GET /api/v1/skills': { status: 200, body: [{ slug: 'pr', name: 'Pull requests' }] },
    'GET /api/v1/projects': {
      status: 200,
      body: { items: [{ key: 'PA', name: 'ProyectoA', role }] },
    },
    'GET /api/v1/tickets': { status: 200, body: { items: [], next_cursor: null } },
    [`GET ${URL}`]: () => ({ status: 200, body: kept }),
    [`POST ${URL}/versions`]: (_, body) => {
      const { definition, since } = body as { definition: Definition; since: string };
      if (since !== kept.updated_at)
        return { status: 409, body: { status: 409, detail: 'It changed.', errors: [] } };
      put({ definition });
      return { status: 200, body: { ...kept.versions[0], definition } };
    },
    [`POST ${URL}/versions/2/publish`]: () => {
      const live = { ...kept.versions[0]!, status: 'published' as const };
      kept = { ...kept, published_version: 2, latest: live, versions: [live, kept.versions[1]!] };
      return { status: 200, body: live };
    },
    'POST /api/v1/flows': { status: 201, body: { ...kept, project: 'PA', scope: 'project' } },
    [`GET ${URL}/versions/1`]: { status: 200, body: { number: 1, definition: kept.definition } },
    'POST /api/v1/tickets/PA-4/flow-runs': { status: 201, body: { ticket: 'PA-4', steps: [] } },
    'GET /api/v1/tickets/PA-4/flow-runs': { status: 200, body: [] },
    [`GET ${URL}/prompt`]: (request) => ({
      status: 200,
      body: { text: `Work on ${new globalThis.URL(request.url).searchParams.get('ticket')}` },
    }),
    [`POST ${URL}/copy`]: (_, body) => {
      const { name, to } = body as { name: string; to: string | null };
      return { status: 201, body: { ...kept, slug: 'copy', name, project: to } };
    },
    [`GET ${URL}/trigger`]: { status: 200, body: trigger() },
    [`GET ${URL}/cost`]: (request) => {
      const ticket = new globalThis.URL(request.url).searchParams.get('ticket');
      const cost = { runs: 0, minutes: ticket ? 40 : null, minutes_max: null };
      const basis = ticket ? 'ticket' : 'none';
      return { status: 200, body: { ...cost, basis, tokens: null, tokens_max: null } };
    },
    [`POST ${URL}/run`]: { status: 201, body: { ticket: 'PA-9', steps: [] } },
    'GET /api/v1/tickets/PA-9/flow-runs': { status: 200, body: [] },
    'GET /api/v1/flow-runs': { status: 200, body: { items: [], next_cursor: null } },
    'GET /api/v1/projects/PA': {
      status: 200,
      body: { key: 'PA', areas: [{ name: 'Backend', archived: false }] },
    },
    'GET /api/v1/flows/copy': () => ({ status: 200, body: { ...kept, slug: 'copy' } }),
  });
  const client = makeClient(me);
  const root = createRootRoute();
  const page = (path: string, component: () => React.ReactNode) =>
    createRoute({ getParentRoute: () => root, path, component });
  const router = createRouter({
    routeTree: root.addChildren([
      page('/flows/$slug', () => <FlowView />),
      page('/t/$key', () => <p>the ticket</p>),
    ]),
    history: createMemoryHistory({ initialEntries: ['/flows/ship?project=PA'] }),
  });
  render(
    <QueryClientProvider client={client}>
      <ThemeModeProvider>
        <ToastProvider>
          {/* The app registers its own router's types; this one only has two routes. */}
          <RouterProvider router={router as never} />
        </ToastProvider>
      </ThemeModeProvider>
    </QueryClientProvider>,
  );
  const saves = () =>
    calls
      .filter((c) => c.method === 'POST' && c.path.startsWith(`${URL}/versions?`))
      .map((c) => (c.body as { definition: Definition }).definition);
  return {
    saves,
    calls,
    put,
    router,
    refetch: () => act(() => client.refetchQueries({ queryKey: flowKeys.detail('ship', 'PA') })),
  };
}

const node = (name: string) => screen.findByRole('group', { name });
const open = async (name: string) =>
  fireEvent.click(within(await node(name)).getByRole('button', { name: new RegExp(`^${name}`) }));
const saved = () => screen.findByText(/^Draft v2 saved/, {}, { timeout: 3000 });

describe('the flow editor', () => {
  it('writes the step inside its node and saves by itself', async () => {
    const { saves } = setup(detail(line('Build', 'Test')));
    await open('Build');
    const build = await node('Build');
    fireEvent.click(within(build).getByRole('button', { name: 'Quina' }));
    fireEvent.change(within(build).getByLabelText('Instructions'), { target: { value: 'Go' } });
    fireEvent.change(within(build).getByRole('combobox', { name: 'Skill' }), {
      target: { value: 'pr' },
    });
    fireEvent.click(screen.getByRole('radio', { name: /A person approves it/ }));
    await waitFor(() => expect(saves()).toHaveLength(1), { timeout: 3000 });
    expect(saves()[0]!.stages[0]).toMatchObject({
      agent: 'agent-qa',
      role: 'QA',
      instructions: 'Go',
      skills: ['pr'],
      gate: 'human',
    });
    expect(await saved()).toBeInTheDocument();
  });

  it('adds a condition after the chosen step, connects it, and undoes it', async () => {
    const { saves } = setup(detail(line('Build', 'Test')));
    await open('Build');
    fireEvent.click(screen.getByRole('button', { name: 'Condition' }));
    const added = await node('Condition');
    expect(added).toHaveTextContent('YesNo');
    expect(await node('Step')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('combobox', { name: 'Next step through No' }), {
      target: { value: 'build' },
    });
    // The step nobody reaches now is said, and the flow waits here until it is fixed.
    const missing = await screen.findByRole('button', { name: '1 thing missing' });
    await act(() => new Promise((done) => setTimeout(done, SAVE_AFTER + 200)));
    expect(saves()).toHaveLength(0);
    fireEvent.click(missing);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Step is not connected to the start.' }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(saves()).toHaveLength(1), { timeout: 3000 });
    expect(saves()[0]!.edges).toContainEqual({
      from: 'condition',
      to: 'build',
      port: 'No',
      when: 'No',
      max_loops: 3,
    });
    for (let i = 0; i < 3; i++) fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.queryByRole('group', { name: 'Condition' })).toBeNull();
  });

  it('changes a connection, moves with the keyboard and removes', async () => {
    setup(detail(line('Build', 'Test', 'Ship')));
    fireEvent.click(await screen.findByRole('button', { name: 'From Build to Test' }));
    fireEvent.change(screen.getByLabelText('When it takes this path'), { target: { value: 'ok' } });
    expect(await screen.findByRole('button', { name: 'From Build to Test' })).toHaveTextContent(
      'ok',
    );
    const test = await node('Test');
    const head = within(test).getByRole('button', { name: /^Test/ });
    const before = test.style.left;
    fireEvent.keyDown(head, { key: 'ArrowRight' });
    expect((await node('Test')).style.left).toBe(`${parseInt(before) + 20}px`);
    fireEvent.keyDown(head, { key: 'Delete' });
    expect(await screen.findByRole('button', { name: 'From Build to Ship' })).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole('button', { name: 'Add a step after Ship' }), {
      key: 'Enter',
    });
    expect(await screen.findByRole('button', { name: 'From Ship to Step' })).toBeInTheDocument();
  });

  it('shows what your Claude changed, and asks when both did', async () => {
    const { put, refetch, saves } = setup(detail(line('Build', 'Test')));
    await node('Build');
    put({ definition: line('Build', 'Test', 'Security') });
    await refetch();
    expect(await node('Security')).toBeInTheDocument();
    expect(screen.getByText(/Someone else changed this flow. You now see/)).toBeInTheDocument();

    await open('Build');
    fireEvent.change(screen.getByLabelText('Step name'), { target: { value: 'Make' } });
    put({ definition: line('Build', 'Lint') });
    const alert = await screen.findByRole('alert', {}, { timeout: 3000 });
    expect(alert).toHaveTextContent('while you were editing it');
    expect(await node('Make')).toBeInTheDocument();
    fireEvent.click(within(alert).getByRole('button', { name: 'Keep mine' }));
    await waitFor(() => expect(saves().at(-1)!.stages).toHaveLength(3), { timeout: 3000 });
    expect(await saved()).toBeInTheDocument();
  });

  it('publishes the draft', async () => {
    setup(detail(line('Build', 'Test')));
    fireEvent.click(await screen.findByRole('button', { name: 'Publish v2' }));
    expect(await screen.findByRole('button', { name: 'v2 published' })).toBeDisabled();
  });

  it('runs on a ticket, with another agent in a step only for it', async () => {
    const { calls, router } = setup(detail(line('Build', 'Test')));
    fireEvent.click(await screen.findByRole('button', { name: 'Run now' }));
    const dialog = within(await screen.findByRole('dialog'));
    fireEvent.change(await dialog.findByLabelText('Ticket'), { target: { value: 'pa-4' } });
    // What it may take shows before it starts.
    expect(await dialog.findByText("From the ticket's estimate.")).toBeInTheDocument();
    const build = (await dialog.findByText('Build')).closest('details')!;
    fireEvent.click(within(build).getByRole('button', { name: 'Quina' }));
    expect(build).toHaveTextContent('Changed');
    fireEvent.click(dialog.getByRole('button', { name: 'Start' }));
    await waitFor(() =>
      expect(router.state.location.search).toEqual({ project: 'PA', ticket: 'PA-4' }),
    );
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
      flow: 'ship',
      changes: { build: { agent: 'agent-qa' } },
    });
    // The page is now the ticket's.
    expect(await screen.findByText('PA-4 does not follow this flow yet')).toBeInTheDocument();
  });

  it('runs on a new ticket that says what there is to do', async () => {
    const { calls, router } = setup(detail(line('Build')));
    fireEvent.click(await screen.findByRole('button', { name: 'Run now' }));
    const dialog = within(await screen.findByRole('dialog'));
    fireEvent.click(dialog.getByRole('radio', { name: 'On a new ticket' }));
    fireEvent.change(dialog.getByLabelText('What there is to do'), {
      target: { value: 'Check who can get into the shop' },
    });
    expect(dialog.getByRole('button', { name: 'Start' })).toBeDisabled();
    await dialog.findByRole('option', { name: 'Backend' });
    fireEvent.change(dialog.getByLabelText('Area'), { target: { value: 'Backend' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Start' }));
    await waitFor(() =>
      expect(router.state.location.search).toEqual({ project: 'PA', ticket: 'PA-9' }),
    );
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
      title: 'Check who can get into the shop',
      area: 'Backend',
      changes: {},
    });
  });

  it('opens its start on the board, and its runs in a tab of their own', async () => {
    const { router } = setup(detail(line('Build')));
    const start = await screen.findByRole('button', { name: /^Start/ });
    fireEvent.click(start);
    expect(await screen.findByRole('radio', { name: 'By hand' })).toBeChecked();
    fireEvent.click(start);
    expect(screen.queryByRole('radio', { name: 'By hand' })).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: 'Runs' }));
    expect(await screen.findByText('This flow has not run yet')).toBeInTheDocument();
    expect(router.state.location.search).toEqual({ project: 'PA', tab: 'runs' });
  });

  it('is only to look at without permission, and a template offers its copy', async () => {
    const { calls } = setup(detail(line('Build'), { project: null, scope: 'global' }), 'member');
    expect(await screen.findByText(/This is everyone's template/)).toBeInTheDocument();
    expect(screen.queryByRole('toolbar')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: "Make PA's copy" }));
    await waitFor(() =>
      expect(calls.find((c) => c.method === 'POST')?.body).toMatchObject({
        project: 'PA',
        based_on: 'ship',
      }),
    );
  });
});

describe('writing to the flow', () => {
  const writeText = vi.fn(async (text: string) => void text);
  beforeEach(() => vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } }));
  afterEach(() => vi.unstubAllGlobals());

  it('makes the prompt for your own Claude', async () => {
    setup(detail(line('Build')));
    fireEvent.change(await screen.findByLabelText('Write to the flow'), {
      target: { value: 'Add a "security" review' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Copy for your Claude' }));
    expect(await screen.findByText(/Paste it in your Claude/)).toBeInTheDocument();
    const prompt = writeText.mock.calls[0]![0];
    expect(prompt).toContain('(ship) of the project PA');
    expect(prompt).toContain('update_flow');
    expect(prompt).toContain('Add a "security" review');
  });

  it('gives the flow with a ticket in it', async () => {
    setup(detail(line('Build')));
    fireEvent.click(await screen.findByRole('button', { name: 'Copy as prompt' }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getByRole('button', { name: 'Copy' })).toBeDisabled();
    fireEvent.change(dialog.getByLabelText('Ticket'), { target: { value: 'PA-4' } });
    expect(await dialog.findByLabelText('The prompt')).toHaveTextContent('Work on PA-4');
    fireEvent.click(dialog.getByRole('button', { name: 'Copy' }));
    expect(await screen.findByText(/watch it move here/)).toBeInTheDocument();
    expect(writeText).toHaveBeenLastCalledWith('Work on PA-4');
  });
});

describe('a copy of the flow', () => {
  const save = async (name: string) => {
    fireEvent.click(await screen.findByRole('button', { name }));
    const dialog = within(await screen.findByRole('dialog'));
    return dialog;
  };

  it('is a template for everyone when an instance admin saves it', async () => {
    const { calls, router } = setup(detail(line('Build')), 'admin', {
      ...ME,
      is_instance_admin: true,
    });
    const dialog = await save('Save as template');
    fireEvent.change(dialog.getByLabelText('Name'), { target: { value: 'Ship it' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/flows/copy'));
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
      name: 'Ship it',
      to: null,
      publish: true,
    });
  });

  it('is a draft in a project for who can not publish there', async () => {
    const { calls } = setup(detail(line('Build')), 'member');
    const dialog = await save('Duplicate');
    expect(dialog.getByText(/saved as a draft/)).toBeInTheDocument();
    fireEvent.click(dialog.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
        name: 'Ship a feature (copy)',
        to: 'PA',
        publish: false,
      }),
    );
  });

  it('is not offered to who only looks', async () => {
    setup(detail(line('Build')), 'viewer');
    expect(await screen.findByRole('button', { name: 'Copy as prompt' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Duplicate' })).toBeNull();
  });
});
