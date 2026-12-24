import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { Note } from '../../../../services/api/notebook';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { note } from '../../lib/fixtures';
import { NoteEntry } from '.';

const N = note({ id: 'n1', source: 'mañana revisar el PR de Mónica' });
const URL_N = '/api/v1/me/notebook/n1';
type Sent = [string, unknown];

function open(entry: Note = N, fail = false) {
  const sent: Sent[] = [];
  const answer = (name: string) => (_req: Request, body: unknown) => {
    sent.push([name, body]);
    if (fail) {
      const detail = 'The link must start with https://';
      return { status: 422, body: { status: 422, detail, errors: [] } };
    }
    const ticket = { key: 'PA-9', title: 'x', status: 'In Progress', category: 'in_progress' };
    return { status: 200, body: name === 'start' ? { ...entry, ticket } : entry };
  };
  mockFetch({
    [`POST ${URL_N}/close`]: answer('close'),
    [`POST ${URL_N}/reopen`]: answer('reopen'),
    [`POST ${URL_N}/start`]: answer('start'),
    [`PATCH ${URL_N}`]: answer('patch'),
    [`DELETE ${URL_N}`]: () => {
      sent.push(['delete', null]);
      return { status: 204, body: null };
    },
    'GET /api/v1/projects': {
      status: 200,
      body: { items: [{ key: 'PA', name: 'Portal' }], next_cursor: null, total: 1 },
    },
    'GET /api/v1/projects/PA': {
      status: 200,
      body: { key: 'PA', name: 'Portal', areas: [{ name: 'Backend' }] },
    },
  });
  renderWithProviders(<NoteEntry note={entry} today="2026-12-22" />);
  return sent;
}
const options = async () =>
  userEvent.click(await screen.findByRole('button', { name: /^Options for/ }));

describe('NoteEntry', () => {
  it('validates with one click', async () => {
    const sent = open();
    await userEvent.click(await screen.findByRole('button', { name: 'Mark as validated' }));
    expect(await screen.findByText('Moved to Closed')).toBeInTheDocument();
    expect(sent[0]![0]).toBe('close');
  });

  it('shows what was said in the chat, and postpones to Monday', async () => {
    const sent = open();
    await options();
    expect(screen.getByText('mañana revisar el PR de Mónica')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Postpone' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Mon 28' }));
    expect(await screen.findByText('Postponed to Mon 28')).toBeInTheDocument();
    expect(sent).toEqual([['patch', { due_date: '2026-12-28' }]]);
  });

  it('starts it creating its ticket, which needs an area', async () => {
    const sent = open();
    await options();
    await userEvent.click(screen.getByRole('button', { name: 'Start' }));
    await screen.findByRole('option', { name: 'PA · Portal' });
    await userEvent.selectOptions(screen.getByLabelText('Create its ticket in'), 'PA');
    const go = screen.getByRole('button', { name: 'Create ticket and start' });
    expect(go).toBeDisabled();
    await screen.findByRole('option', { name: 'Backend' });
    await userEvent.selectOptions(screen.getByLabelText('Area'), 'Backend');
    await userEvent.type(screen.getByLabelText('Branch'), 'fix/board');
    await userEvent.click(go);
    expect(await screen.findByText('PA-9 created and assigned to you')).toBeInTheDocument();
    expect(sent).toEqual([
      ['start', { type: 'task', project: 'PA', area: 'Backend', branch: 'fix/board' }],
    ]);
  });

  it('edits it, and says what the server refused', async () => {
    const sent = open(N, true);
    await options();
    await userEvent.click(screen.getByRole('button', { name: 'Edit' }));
    await userEvent.type(screen.getByLabelText('Links'), 'ftp://x');
    await userEvent.type(screen.getByLabelText('Tags'), 'review, mac');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('must start with https://');
    expect(sent[0]![1]).toMatchObject({ links: ['ftp://x'], tags: ['review', 'mac'] });
    expect(sent[0]![1]).not.toHaveProperty('ticket');
  });

  it('asks before deleting', async () => {
    const sent = open();
    await options();
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(sent).toEqual([]);
    const buttons = await screen.findAllByRole('button', { name: 'Delete' });
    await userEvent.click(buttons[buttons.length - 1]!);
    await waitFor(() => expect(sent).toEqual([['delete', null]]));
  });

  it('puts a closed entry back in Pending', async () => {
    const sent = open(note({ id: 'n1', closed_at: '2026-12-21T16:00:00Z' }));
    expect(await screen.findByRole('button', { name: 'Validated' })).toBeDisabled();
    await options();
    await userEvent.click(screen.getByRole('button', { name: 'Reopen' }));
    expect(await screen.findByText('Back in Pending')).toBeInTheDocument();
    expect(sent[0]![0]).toBe('reopen');
  });
});
