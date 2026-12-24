import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Note } from '../../../../services/api/notebook';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { note } from '../../lib/fixtures';
import { NotebookView } from '.';

const SUMMARY = {
  date: '2026-12-22',
  pending: 2,
  due_today: [],
  late: [],
  left_yesterday: [],
  closed_yesterday: 4,
  focus: [],
  closed_by_day: [],
  blocks: [
    { type: 'note', tone: 'ok', text: 'Yesterday you closed 4.' },
    { type: 'tiles', items: [{ label: 'Pending', value: 2, tone: 'neutral' }] },
    { type: 'bars', x: ['Mon'], series: [{ name: 'Closed', values: [1] }] },
  ],
};
const page = (items: Note[], next: string | null = null) => ({
  items,
  next_cursor: next,
  counts: { pending: 2, closed: 1 },
});
const LATE = note({ id: 'late', text: 'Pedir los casos de prueba', due_date: '2026-12-21' });
const TODAY = note({ id: 'today', text: 'Revisar el PR de Mónica', due_date: '2026-12-22' });
const DONE = note({ id: 'done', text: 'Elegir el ícono', closed_at: '2026-12-21T16:00:00Z' });

function open(extra: Parameters<typeof mockFetch>[0] = {}) {
  mockFetch({
    'GET /api/v1/me/notebook/summary': { status: 200, body: SUMMARY },
    'GET /api/v1/me/notebook': (req) => {
      const q = new URL(req.url).searchParams;
      if (q.get('page') === 'closed') return { status: 200, body: page([DONE]) };
      if (q.get('cursor')) return { status: 200, body: page([note({ id: 'x', text: 'Idea' })]) };
      return { status: 200, body: page([LATE, TODAY], '2') };
    },
    ...extra,
  });
  renderWithProviders(<NotebookView />);
}

describe('NotebookView', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 22, 9) });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows where you left off and the pending entries by date, with more on demand', async () => {
    open();
    expect(await screen.findByText('Yesterday you closed 4.')).toBeInTheDocument();
    const late = await screen.findByRole('region', { name: /Late/ });
    expect(within(late).getByText('Pedir los casos de prueba')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: /Today/ })).toHaveTextContent('Revisar el PR');
    await userEvent.click(screen.getByRole('button', { name: 'Show older ones' }));
    expect(await screen.findByText('Idea')).toBeInTheDocument();
  });

  it('writes an entry in one line, with its day and link', async () => {
    const sent: unknown[] = [];
    open({
      'POST /api/v1/me/notebook': (_req, body) => {
        sent.push(body);
        return { status: 201, body: { items: [TODAY] } };
      },
    });
    const box = await screen.findByRole('textbox', { name: 'New entry' });
    await userEvent.type(box, 'tomorrow watch the talk https://example.com/mcp');
    expect(screen.getByText(/Wed 23 · 1 link/)).toBeInTheDocument();
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(box).toHaveValue(''));
    expect(sent).toEqual([
      {
        entries: [
          {
            text: 'Watch the talk',
            due_date: '2026-12-23',
            links: ['https://example.com/mcp'],
            tags: [],
            source: null,
          },
        ],
      },
    ]);
  });

  it('opens the Closed page', async () => {
    open();
    await userEvent.click(await screen.findByRole('tab', { name: /Closed/ }));
    expect(await screen.findByText('Elegir el ícono')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Order' })).not.toBeInTheDocument();
  });

  it('says how to begin when the notebook is empty', async () => {
    open({ 'GET /api/v1/me/notebook': { status: 200, body: page([]) } });
    expect(await screen.findByText('Nothing pending')).toBeInTheDocument();
  });
});
