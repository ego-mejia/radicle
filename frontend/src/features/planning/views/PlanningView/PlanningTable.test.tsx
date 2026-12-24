import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeClient, mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { planRow, planView, project } from '../../test/fixtures';
import { PlanningView } from '.';

const VIEWS = '/api/v1/planning/views';

function setup(path: string, view = planView()) {
  let saved = view;
  const answer = (body: unknown) => {
    const change = body as { rows?: Record<string, object>; columns?: never; name?: string };
    const { rows, ...rest } = change;
    saved = {
      ...saved,
      ...rest,
      rows: saved.rows.map((r) => ({ ...r, ...rows?.[r.project_key], lead: r.lead })),
    };
    return { status: 200, body: saved };
  };
  const calls = mockFetch({
    'GET /api/v1/projects': {
      status: 200,
      body: { items: [project('RAD', 'Radicle'), project('VG', 'VitaeGap')] },
    },
    'GET /api/v1/planning/table': {
      status: 200,
      body: { rows: [planRow('RAD', 'Radicle'), planRow('VG', 'VitaeGap', { state: 'at_risk' })] },
    },
    'GET /api/v1/planning/people': {
      status: 200,
      body: { people: [{ handle: 'monica', display_name: 'Mónica', kind: 'human' }], groups: [] },
    },
    [`GET ${VIEWS}`]: () => ({ status: 200, body: { items: [saved] } }),
    [`POST ${VIEWS}`]: (_, body) => answer(body),
    [`GET ${VIEWS}/v1`]: () => ({ status: 200, body: saved }),
    [`PATCH ${VIEWS}/v1`]: (_, body) => answer(body),
    [`DELETE ${VIEWS}/v1`]: { status: 200, body: null },
  });
  renderWithProviders(<PlanningView />, makeClient(), path);
  return (method: string) => calls.filter((c) => c.method === method).map((c) => c.body);
}

describe('the projects table', () => {
  it('filters by state before saving, and saves what you see with a name', async () => {
    const sent = setup('/planning?tab=table');
    expect(await screen.findByRole('row', { name: /VitaeGap/ })).toHaveTextContent('At risk');
    expect(screen.queryByRole('combobox')).toBeNull(); // dates and leads need a saved view
    fireEvent.click(screen.getByRole('button', { name: 'Columns and states' }));
    fireEvent.click(await screen.findByRole('button', { name: 'At risk' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next milestone' }));
    expect(screen.queryByRole('row', { name: /Radicle/, hidden: true })).toBeNull();
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });

    fireEvent.click(await screen.findByRole('button', { name: 'Save view' }));
    expect(await screen.findByText(/It keeps the chosen projects \(RAD, VG\)/)).toBeVisible();
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Plan Q1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Saved view')).toBeInTheDocument();
    expect(sent('POST')).toEqual([
      {
        name: 'Plan Q1',
        projects: ['RAD', 'VG'],
        columns: ['lead', 'start', 'end', 'progress', 'state'],
        states: ['at_risk'],
      },
    ]);
  });

  it('saves each change of an open view', async () => {
    const sent = setup('/planning?tab=table&view=v1');
    expect(await screen.findByText(/made by you · shared with Diseño/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^End of Radicle/ }));
    const day = screen.getByLabelText('End of Radicle');
    fireEvent.change(day, { target: { value: '2027-02-01' } });
    fireEvent.keyDown(day, { key: 'Enter' });
    await waitFor(() => expect(sent('PATCH')).toEqual([{ rows: { RAD: { end: '2027-02-01' } } }]));
    const lead = screen.getByLabelText('Lead of VitaeGap');
    await within(lead).findByRole('option', { name: 'Mónica' });
    fireEvent.change(lead, { target: { value: 'monica' } });
    await waitFor(() => expect(sent('PATCH')[1]).toEqual({ rows: { VG: { lead: 'monica' } } }));
    // The chips show the view's projects and change them.
    fireEvent.click(screen.getByRole('button', { name: /VG VitaeGap/ }));
    await waitFor(() => expect(sent('PATCH')[2]).toEqual({ projects: ['VG'] }));
  });

  it('only lets you look at a view that is shared to look at', async () => {
    const owner = { handle: 'monica', display_name: 'Mónica', kind: 'human' as const };
    setup('/planning?tab=table&view=v1', planView({ mine: false, can_edit: false, owner }));
    expect(await screen.findByText(/made by Mónica/)).toHaveTextContent('you can look at it');
    expect(screen.queryByRole('button', { name: /End of Radicle/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Columns and states' })).toBeNull();
    expect(screen.queryByRole('group', { name: 'Projects' })).toBeNull();
  });

  it('asks for a name before sharing a table that is not saved', async () => {
    const sent = setup('/planning?p=RAD');
    fireEvent.click(await screen.findByRole('button', { name: 'Share' }));
    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'Plan Q1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save and share' }));
    expect(await screen.findByRole('dialog', { name: 'Share Plan Q1' })).toBeInTheDocument();
    expect(sent('POST')[0]).toMatchObject({ name: 'Plan Q1', projects: ['RAD'] });
  });

  it('says when a view is not there', async () => {
    setup('/planning?tab=table&view=nope');
    expect(await screen.findByText(/isn't shared with you/)).toBeInTheDocument();
  });
});
