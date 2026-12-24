import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n from '../../../../i18n';
import { localDay } from '../../../../lib/format';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { ReportsWork } from '.';

const n = (id: string, value: number, query: string | null = `project = PA AND ${id}`) => ({
  id,
  value,
  unit: 'tickets',
  what: id,
  query,
});
const NUMBERS = {
  start: '2026-12-18',
  end: '2026-12-24',
  items: [
    n('closed', 4),
    n('closed_before', 6),
    n('open', 9),
    n('blocked', 2),
    n('late', 0),
    n('milestone:Launch 2.0:total', 14),
    n('milestone:Launch 2.0:done', 9),
    n('milestone:Launch 2.0:left', 5),
    n('milestone:Launch 2.0:percent', 64, null),
  ],
};
const report = (id: string, title: string, rest = {}) => ({
  node: { id, kind: 'page', title, slug: 'x', icon: null },
  space: 'eng',
  title,
  about: `${title}: the days`,
  project: 'PA',
  ticket: null,
  submission_id: null,
  updated_at: '2026-12-24T10:00:00Z',
  ...rest,
});
const estimate = { minutes: 2, minutes_max: 4, tokens: 60000, tokens_max: 120000 };
const WRITTEN = {
  items: [report('p1', 'Shop is on time')],
  waiting: [report('p2', 'You can export your orders', { ticket: 'PA-7', submission_id: 's1' })],
  unwritten: [{ key: 'PA-9', title: 'Refunds' }],
  project_estimate: estimate,
  ticket_estimate: { ...estimate, minutes: 1 },
};
const NONE = { ...WRITTEN, items: [], waiting: [], unwritten: [] };

function work(written: object = WRITTEN, status = 200) {
  const body = status === 200 ? written : { status, detail: 'No access to Docs', errors: [] };
  const calls = mockFetch({
    'GET /api/v1/projects/PA/report-numbers': { status: 200, body: NUMBERS },
    'GET /api/v1/folio/reports': { status, body },
  });
  renderWithProviders(<ReportsWork project="PA" picker={<span>PA</span>} />);
  return calls;
}

describe('ReportsWork', () => {
  beforeEach(() => i18n.changeLanguage('en'));

  it('shows the numbers with their tickets, and how the milestone is', async () => {
    const calls = work();
    const closed = await screen.findByRole('link', { name: /4\s*closed\s*6 before/ });
    expect(closed.getAttribute('href')).toContain('/p/PA/list?q=');
    expect(screen.getByRole('link', { name: /2\s*blocked/ })).toBeVisible();
    expect(screen.getByRole('progressbar', { name: 'Launch 2.0' })).toHaveAttribute(
      'aria-valuenow',
      '64',
    );
    expect(screen.getByText('9 of 14 done, 5 left')).toBeVisible();
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Days' }), '30');
    await waitFor(() => {
      const asked = calls.filter((c) => c.path.includes('report-numbers')).at(-1)!.path;
      const query = new URLSearchParams(asked.split('?')[1]);
      const days = Date.parse(query.get('to')!) - Date.parse(query.get('from')!);
      expect([days / 86_400_000, query.get('to')]).toEqual([29, localDay()]);
    });
  });

  it('lists the reports, first the one that waits for you', async () => {
    work();
    const waits = await screen.findByRole('link', { name: /You can export your orders/ });
    expect(waits).toHaveAttribute('href', '/approvals');
    expect(within(waits).getByText('To approve')).toBeVisible();
    expect(screen.getByRole('link', { name: /Shop is on time: the days/ })).toHaveAttribute(
      'href',
      '/folio/p/p1',
    );
  });

  it('has the prompt to document a closed ticket', async () => {
    work();
    await userEvent.click(await screen.findByRole('button', { name: 'Document' }));
    expect(await screen.findByRole('dialog', { name: 'Document PA-9' })).toBeVisible();
    expect(screen.getByText('~1 min')).toBeVisible();
    const prompt = screen.getByLabelText('The prompt');
    expect(prompt).toHaveTextContent('get_prompt("pixel")');
    expect(prompt).toHaveTextContent('what PA-9 left done');
    expect(prompt).toHaveTextContent('Approve nothing');
  });

  it('asks for a report of the days you picked', async () => {
    work(NONE);
    expect(await screen.findByText('PA has no reports yet.')).toBeVisible();
    expect(screen.getByText('Everything closed lately has its page.')).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Write a report' }));
    const dialog = await screen.findByRole('dialog', { name: 'Write how PA is going' });
    expect(within(dialog).getByText('tickets closed in those days')).toBeVisible();
    expect(within(dialog).getByText(new RegExp(`to ${localDay()}: the numbers`))).toBeVisible();
  });

  it('compares a loose report with a direct one', async () => {
    work();
    expect(await screen.findByText(/Shop is on time: 9 of 14 done/)).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Loose' }));
    expect(screen.getByText('Weekly report of the Shop project')).toBeVisible();
    expect(screen.queryByText(/9 of 14 done, 5 left for/)).toBeNull();
  });

  it('says why when it cannot read Docs', async () => {
    work({}, 403);
    expect(await screen.findByRole('alert')).toHaveTextContent('No access to Docs');
  });
});
