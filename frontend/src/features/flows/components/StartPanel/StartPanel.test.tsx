import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { FlowDetail } from '../../../../services/api/flows';
import type { FlowTrigger, FlowTriggerIn } from '../../../../services/api/flowTriggers';
import { makeClient, mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { detail, line, trigger } from '../../test/fixtures';
import { StartPanel } from '.';

const URL = '/api/v1/flows/ship';
const github = { name: 'app', full_name: 'monica/shop', connection: { problem: null } };

type Setup = {
  now?: Partial<FlowTrigger>;
  flow?: Partial<FlowDetail>;
  repos?: unknown[];
  canSet?: boolean;
  project?: string;
};

function setup({ now, flow, repos = [github], canSet = true, project = 'PA' }: Setup = {}) {
  let kept = trigger(now);
  const calls = mockFetch({
    [`GET ${URL}/trigger`]: () => ({ status: 200, body: kept }),
    [`PUT ${URL}/trigger`]: (_, body) => {
      kept = { ...kept, ...(body as FlowTriggerIn), set_by: 'luis' } as FlowTrigger;
      if (kept.kind === 'schedule') kept.next_run_at = '2026-12-28T15:00:00Z';
      return { status: 200, body: kept };
    },
    [`GET ${URL}/cost`]: {
      status: 200,
      body: {
        basis: 'runs',
        runs: 3,
        minutes: 38,
        minutes_max: 60,
        tokens: 71_000,
        tokens_max: 71_000,
      },
    },
    'GET /api/v1/projects/PA': {
      status: 200,
      body: {
        key: 'PA',
        areas: [
          { name: 'Backend', archived: false },
          { name: 'Old', archived: true },
        ],
      },
    },
    'GET /api/v1/projects/PA/github': { status: 200, body: { repos } },
  });
  renderWithProviders(
    <StartPanel flow={detail(line('Build'), flow)} project={project} canSet={canSet} />,
    makeClient(),
  );
  return { sent: () => calls.filter((c) => c.method === 'PUT').map((c) => c.body) };
}
const pick = async (name: string) => fireEvent.click(await screen.findByRole('radio', { name }));
const choose = async (label: string, value: string) => {
  const field = await screen.findByLabelText(label);
  await waitFor(() =>
    expect(within(field).getByRole('option', { name: value })).toBeInTheDocument(),
  );
  fireEvent.change(field, { target: { value } });
};
const save = () => screen.getByRole('button', { name: 'Save' });

describe('what starts a flow', () => {
  it('is a time, on the clock of whoever sets it', async () => {
    const { sent } = setup();
    await pick('On a schedule');
    fireEvent.change(screen.getByLabelText('Days'), { target: { value: 'weekday' } });
    fireEvent.change(screen.getByLabelText('Time'), { target: { value: '08:30' } });
    // A ticket needs somewhere to go.
    expect(save()).toBeDisabled();
    await choose('Area', 'Backend');
    expect(screen.queryByRole('option', { name: 'Old' })).toBeNull();
    fireEvent.click(save());
    expect(await screen.findByText(/^Next:/)).toBeInTheDocument();
    expect(screen.getByText("Runs with @luis's permissions")).toBeInTheDocument();
    expect(sent()).toEqual([
      expect.objectContaining({
        kind: 'schedule',
        every: 'weekday',
        at: '08:30',
        area: 'Backend',
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      }),
    ]);
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
  });

  it('is a push to a branch of the only repo, or a pull request', async () => {
    const { sent } = setup();
    await pick('GitHub event');
    await waitFor(() => expect(screen.getByLabelText('Repo')).toHaveValue('monica/shop'));
    expect(screen.getByLabelText('Branch')).toHaveValue('main');
    expect(screen.getByText('Each time it creates a ticket there.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('On'), { target: { value: 'github.pr_opened' } });
    expect(screen.queryByLabelText('Branch')).toBeNull();
    expect(screen.getByText(/already has a ticket/)).toBeInTheDocument();
    await choose('Area', 'Backend');
    fireEvent.click(save());
    await waitFor(() =>
      expect(sent()).toEqual([
        expect.objectContaining({ kind: 'github.pr_opened', repo: 'monica/shop', branch: null }),
      ]),
    );
  });

  it('says where to connect a repo when there is none', async () => {
    setup({ repos: [{ ...github, connection: null }] });
    await pick('GitHub event');
    expect(await screen.findByRole('link', { name: 'Connect one' })).toHaveAttribute(
      'href',
      '/p/PA/github',
    );
  });

  it('goes back to by hand, and a flow of drafts needs no area', async () => {
    const { sent } = setup({
      now: { kind: 'schedule', every: 'mon', at: '09:00', timezone: 'UTC' },
      flow: { ticket_type: 'draft' },
    });
    expect(await screen.findByRole('radio', { name: 'On a schedule' })).toBeChecked();
    expect(screen.queryByLabelText('Area')).toBeNull();
    await pick('By hand');
    fireEvent.click(save());
    await waitFor(() => expect(sent()).toEqual([expect.objectContaining({ kind: 'manual' })]));
  });

  it('says why it did not start and what the next run may take', async () => {
    setup({ now: { kind: 'schedule', every: 'mon', at: '09:00', problem: 'flow_untaken' } });
    expect(await screen.findByRole('alert')).toHaveTextContent('nobody had taken the run');
    expect(
      await screen.findByText('~38m of your Claude, up to 1h · ~71K tokens'),
    ).toBeInTheDocument();
    expect(screen.getByText('From the last 3 runs.')).toBeInTheDocument();
  });

  it('is only to look at without permission or without a version', async () => {
    setup({ canSet: false });
    expect(await screen.findByRole('radio', { name: 'By hand' })).toBeDisabled();
    expect(screen.getByText(/person who administers the project/)).toBeInTheDocument();
  });

  it('asks for a published version first', async () => {
    setup({ flow: { published_version: null } });
    expect(await screen.findByRole('radio', { name: 'By hand' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Run now' })).toBeNull();
  });

  it('starts by hand in a template', () => {
    setup({ project: '' });
    return expect(screen.findByText(/A template starts by hand/)).resolves.toBeInTheDocument();
  });
});
