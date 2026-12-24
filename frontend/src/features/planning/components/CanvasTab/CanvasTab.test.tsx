import { act, createEvent, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import type { MilestoneWaves } from '../../../../services/api/milestoneWaves';
import { makeClient, mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { detail, line } from '../../../flows/test/fixtures';
import { planned, wavesOfPlan } from '../../test/fixtures';
import { TICKET_TYPE } from '../TicketMap';
import { CanvasTab } from '.';

const flow = {
  run: 'r1',
  slug: 'ship',
  name: 'Ship',
  status: 'active' as const,
  step: 'Decide',
  step_status: 'approval' as const,
  done: 3,
  count: 8,
  waiting: true,
};
const PLAN = wavesOfPlan([
  [
    planned('PA-1', { title: 'Export', flow }),
    planned('PA-2', {
      title: 'Theme',
      flow: { ...flow, waiting: false, step_status: 'running', done: 1 },
    }),
  ],
  [planned('PA-3', { title: 'Import', blocked_by: ['PA-1'], moved: true })],
]);
const ALL = ['ticket.edit', 'ticket.create', 'link.manage'];
const loose = { key: 'PA-7', title: 'Loose one' };

function setup(plan: MilestoneWaves = PLAN, permissions = ALL, flows = [detail(line('Build'))]) {
  const made = { ...detail(line('Explain')), slug: 'solve-a-ticket', name: 'Solve a ticket' };
  const calls = mockFetch({
    'GET /api/v1/projects/PA/milestones/V1/waves': { status: 200, body: plan },
    'GET /api/v1/projects/PA': {
      status: 200,
      body: {
        key: 'PA',
        role: 'admin',
        permissions,
        areas: [
          { name: 'Backend', archived: false },
          { name: 'Old', archived: true },
          { name: 'Frontend', archived: false },
        ],
      },
    },
    'GET /api/v1/flows': { status: 200, body: flows },
    'POST /api/v1/flows': { status: 201, body: made },
    'POST /api/v1/flows/solve-a-ticket/versions/1/publish': { status: 200, body: {} },
    'GET /api/v1/flows/ship/versions/1': {
      status: 200,
      body: { number: 1, definition: line('Build', 'Test') },
    },
    'GET /api/v1/agents': { status: 200, body: [] },
    'GET /api/v1/tickets': { status: 200, body: { items: [loose], next_cursor: null } },
    'GET /api/v1/tickets/PA-7': { status: 200, body: { ...loose, version: 5 } },
    'PATCH /api/v1/tickets/PA-7': { status: 200, body: {} },
    'PATCH /api/v1/tickets/PA-1': { status: 200, body: {} },
    'PATCH /api/v1/tickets/PA-3': { status: 200, body: {} },
    'POST /api/v1/tickets/PA-2/links': { status: 201, body: {} },
    'DELETE /api/v1/links/PA-1-PA-3': { status: 204, body: undefined },
    'POST /api/v1/projects/PA/milestones/V1/tickets': (_, body) => ({
      status: 201,
      body: {
        tickets: (body as { tickets: unknown[] }).tickets.map((_t, i) => planned(`PA-${20 + i}`)),
        waves: {},
      },
    }),
  });
  renderWithProviders(
    <CanvasTab
      milestones={[
        { project_key: 'PA', name: 'V0', state: 'done' },
        { project_key: 'PA', name: 'V1', state: 'on_track' },
      ]}
      onChoose={(id) => calls.push({ method: 'CHOOSE', path: id, body: null })}
    />,
    makeClient(),
  );
  const sent = (method: string) => calls.filter((c) => c.method === method);
  return { calls, sent };
}

/** jsdom has no pointer events with coordinates. */
function pointer(type: string, x: number, y: number) {
  const event = new MouseEvent(type, { bubbles: true, button: 0, clientX: x, clientY: y });
  Object.assign(event, { pointerId: 1 });
  return event;
}
const card = async (key: string) =>
  (await screen.findByRole('button', { name: new RegExp(`^${key},`) })).closest<HTMLElement>(
    '[data-ticket]',
  )!;
function drag(from: Element, by: [number, number]) {
  act(() => void from.dispatchEvent(pointer('pointerdown', 100, 100)));
  act(() => void from.dispatchEvent(pointer('pointermove', 100 + by[0], 100 + by[1])));
  act(() => void from.dispatchEvent(pointer('pointerup', 100 + by[0], 100 + by[1])));
}

beforeEach(() => localStorage.clear());

describe('the canvas of tickets', () => {
  it('shows each ticket with how far it got, and what waits for what', async () => {
    const { sent } = setup();
    // The first milestone with work left.
    expect(await screen.findByLabelText('Milestone')).toHaveValue('PA/V1');
    expect(await card('PA-1')).toHaveTextContent('Waits for you');
    expect(await card('PA-2')).toHaveTextContent('1 of 8 steps');
    await waitFor(async () => expect(await card('PA-3')).toHaveTextContent('2 steps'));
    expect(screen.getByText('Wave 2')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'PA-3 waits for PA-1. Remove the arrow' }));
    await waitFor(() => expect(sent('DELETE')).toHaveLength(1));
    expect(await screen.findByText('PA-3 no longer waits for PA-1.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Milestone'), { target: { value: 'PA/V0' } });
    expect(sent('CHOOSE')[0]!.path).toBe('PA/V0');
  });

  it('moves a ticket to the wave where it is let go, or from its menu', async () => {
    const { sent } = setup();
    const open = within(await card('PA-1')).getByRole('button', { name: /^PA-1,/ });
    drag(open, [700, 0]);
    await waitFor(() => expect(sent('PATCH')[0]?.body).toEqual({ wave: 3, expected_version: 3 }));
    // A nudge inside its own wave is nothing.
    drag(open, [20, 0]);
    await userEvent.click(screen.getByRole('button', { name: 'More of PA-3' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Follow its links again' }));
    await waitFor(() =>
      expect(sent('PATCH')[1]?.body).toEqual({ wave: null, expected_version: 3 }),
    );
    expect(sent('PATCH')).toHaveLength(2);
  });

  it('draws an arrow from a ticket to the one that has to wait', async () => {
    const { sent } = setup();
    const target = await card('PA-3');
    document.elementFromPoint = () => target;
    drag(within(await card('PA-2')).getByTitle(/Drag it to the ticket/), [300, 0]);
    await waitFor(() => expect(sent('POST')[0]?.body).toEqual({ type: 'blocks', target: 'PA-3' }));
    expect(await screen.findByText('PA-3 now waits for PA-2.')).toBeInTheDocument();
  });

  it('adds a ticket without a milestone, with its button or dropped on a wave', async () => {
    const { sent } = setup();
    fireEvent.click(await screen.findByRole('button', { name: 'Add PA-7 to the map' }));
    const body = { milestone: 'V1', expected_version: 5 };
    await waitFor(() => expect(sent('PATCH')[0]?.body).toEqual({ ...body, wave: null }));
    const data = { getData: (type: string) => (type === TICKET_TYPE ? 'PA-7' : '') };
    const map = screen.getByRole('group', { name: 'Map of tickets' });
    const drop = createEvent.drop(map, { dataTransfer: data });
    Object.assign(drop, { clientX: 0, clientY: 0 });
    fireEvent(map, drop);
    await waitFor(() => expect(sent('PATCH')[1]?.body).toEqual({ ...body, wave: 1 }));
  });

  it('creates the tickets of a pasted plan, with what goes in parallel', async () => {
    const { sent } = setup();
    fireEvent.click(await screen.findByRole('button', { name: 'Create tickets from your plan' }));
    const dialog = within(await screen.findByRole('dialog'));
    const text = '- Save the theme\n  - On the phone\n- Check it\n\n- Clean up';
    fireEvent.paste(dialog.getByLabelText('Ticket 1'), { clipboardData: { getData: () => text } });
    expect(dialog.getByText('With 1 item on its checklist')).toBeInTheDocument();
    const create = dialog.getByRole('button', { name: 'Create 3 tickets' });
    expect(create).toBeDisabled();
    fireEvent.change(dialog.getByLabelText('Area of ticket 1'), { target: { value: 'Backend' } });
    fireEvent.change(dialog.getByLabelText('Area of ticket 3'), { target: { value: 'Frontend' } });
    // The new ones go after the waves there are, unless someone says otherwise.
    expect(dialog.getAllByText('Wave 3')).toHaveLength(2);
    expect(dialog.getByText('Wave 4')).toBeInTheDocument();
    fireEvent.change(dialog.getByLabelText('The first ones go in'), { target: { value: '2' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Add another' }));
    fireEvent.click(dialog.getByRole('button', { name: 'Remove ticket 4' }));
    fireEvent.click(create);
    await waitFor(() => expect(sent('POST')).toHaveLength(1));
    const same = { type: 'task', tags: [], description_md: '' };
    expect(sent('POST')[0]!.body).toEqual({
      first_wave: 2,
      tickets: [
        {
          ...same,
          title: 'Save the theme',
          area: 'Backend',
          parallel: false,
          description_md: '- [ ] On the phone',
        },
        { ...same, title: 'Check it', area: 'Backend', parallel: true },
        { ...same, title: 'Clean up', area: 'Frontend', parallel: false },
      ],
    });
    expect(
      await screen.findByText('3 tickets were created: PA-20, PA-21, PA-22.'),
    ).toBeInTheDocument();
  });

  it('creates the template of steps when the project has none, and uses it', async () => {
    const { sent } = setup(PLAN, ALL, []);
    fireEvent.click(await screen.findByRole('button', { name: 'Create the 8-step template' }));
    await waitFor(() => expect(sent('POST')).toHaveLength(2));
    const body = sent('POST')[0]!.body as { name: string; definition: { stages: unknown[] } };
    expect(body.name).toBe('Solve a ticket');
    expect(body.definition.stages).toHaveLength(8);
    expect(sent('POST')[1]!.path).toContain('/versions/1/publish');
    expect(localStorage.getItem('radicle.solver.PA')).toBe('solve-a-ticket');
  });

  it('only shows it to who only reads', async () => {
    setup(PLAN, []);
    await card('PA-1');
    expect(screen.getByText('PA-3 waits for PA-1.')).toBeInTheDocument();
    for (const name of [/Remove the arrow/, /to the map/, 'Create tickets from your plan'])
      expect(screen.queryByRole('button', { name })).toBeNull();
  });

  it('says how to begin in a milestone without tickets', async () => {
    setup(wavesOfPlan([]));
    expect(await screen.findByText('This milestone has no tickets')).toBeInTheDocument();
  });
});
