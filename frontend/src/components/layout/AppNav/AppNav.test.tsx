import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { folioKeys } from '../../../services/api/folio';
import { ME, makeClient, mockFetch, renderWithProviders } from '../../../test/renderWithProviders';
import { AppNav } from '.';

const SPACES = [
  { key: 'ing', name: 'Ingeniería', kind: 'team', icon: null },
  { key: 'ai', name: 'AI Tools', kind: 'team', icon: '🤖' },
  { key: '~luis', name: 'Luis', kind: 'personal', icon: null },
];
const PROJECTS = [{ key: 'RAD', name: 'Huerto', role: 'admin', archived: false }];

type Role = 'admin' | 'creator' | 'reader' | null;

function setup(role: Role, path = '/tickets', instanceAdmin = false, projects = PROJECTS) {
  const folio = role && { handle: 'luis', display_name: 'Luis', kind: 'human', role };
  mockFetch({
    'GET /api/v1/agents': {
      status: 200,
      body: [{ handle: 'bolt', display_name: 'Bolt', prompts_pending: 1 }],
    },
    'GET /api/v1/agents/bolt/prompt-versions': {
      status: 200,
      body: [{ number: 2, status: 'proposed', created_at: '2026-12-20T09:00:00Z' }],
    },
    'GET /api/v1/skills': {
      status: 200,
      body: [
        {
          slug: 'jira',
          name: 'Jira',
          latest: { number: 1, status: 'in_review', created_at: '2026-12-19T09:00:00Z' },
        },
      ],
    },
    'GET /api/v1/folio/me': folio ? { status: 200, body: folio } : { status: 404, body: {} },
    'GET /api/v1/projects': { status: 200, body: { items: projects } },
    'GET /api/v1/templates': { status: 200, body: { items: [] } },
    'GET /api/v1/folio/spaces': { status: 200, body: { items: SPACES } },
    'GET /api/v1/folio/submissions': {
      status: 200,
      body: { items: [{ id: 's1', title: 'Week', created_at: '2026-12-18T09:00:00Z' }] },
    },
    'GET /api/v1/folio/me/tasks': {
      status: 200,
      body: {
        items: [
          { id: 't1', bucket: 'today' },
          { id: 't2', bucket: 'upcoming' },
        ],
      },
    },
  });
  const client = makeClient({ ...ME, is_instance_admin: instanceAdmin });
  client.setQueryData(folioKeys.me, folio);
  renderWithProviders(<AppNav open={false} onClose={() => {}} />, client, path);
}

describe('AppNav', () => {
  it('leads with To approve and Planning, leaves Radi to its button and groups the agents', async () => {
    setup('reader');
    const main = await screen.findByRole('navigation', { name: 'Main navigation' });
    expect(within(main).getByRole('link', { name: 'Planning' })).toHaveAttribute(
      'href',
      '/planning',
    );
    // Radi has its own floating button (RAD-185), so the sidebar has no Radi entry.
    expect(within(main).queryByRole('button', { name: 'Radi' })).not.toBeInTheDocument();
    expect(within(main).queryByRole('link', { name: 'Radi' })).not.toBeInTheDocument();
    expect(await within(main).findByRole('link', { name: 'To approve 2' })).toHaveAttribute(
      'href',
      '/approvals',
    );
    const agents = screen.getByRole('navigation', { name: 'Agents' });
    expect(within(agents).getByRole('link', { name: 'Agents' })).toHaveAttribute('href', '/agents');
    expect(within(agents).getByRole('link', { name: 'Skills 1' })).toHaveAttribute(
      'href',
      '/skills',
    );
    expect(within(agents).getByRole('link', { name: 'Prompts 1' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Radi and MCP' })).toHaveAttribute('href', '/me');
  });

  it('is one sidebar for the whole app: Tickets, Docs, projects and saved views', async () => {
    setup('reader');
    const aside = await screen.findByRole('complementary');
    expect(within(aside).getByRole('link', { name: /Radicle/ })).toHaveAttribute(
      'href',
      '/approvals',
    );
    expect(screen.getByRole('link', { name: 'Tickets' })).toHaveAttribute('href', '/tickets');
    expect(screen.getByRole('link', { name: 'Docs' })).toHaveAttribute('href', '/folio');
    expect(screen.getByRole('link', { name: 'Projects' })).toHaveAttribute('href', '/');
    expect(await screen.findByRole('link', { name: /Huerto/ })).toHaveAttribute(
      'href',
      '/p/RAD/board',
    );
    const saved = screen.getByRole('navigation', { name: 'Saved views' });
    expect(within(saved).getByRole('link', { name: 'My tickets' })).toBeInTheDocument();
    expect(aside).not.toHaveTextContent(/Docket|Folio/);
  });

  it('hides Docs from people without access and Admin from non-admins', async () => {
    setup(null);
    await screen.findByRole('link', { name: 'Tickets' });
    expect(screen.queryByRole('link', { name: 'Docs' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument();
  });

  it('lets instance admins start a project from the sidebar', async () => {
    setup('reader', '/tickets', true);
    fireEvent.click(await screen.findByRole('button', { name: 'New project' }));
    expect(await screen.findByRole('dialog', { name: 'Create project' })).toBeInTheDocument();
  });

  it('invites an admin with no projects to create the first one', async () => {
    setup('reader', '/tickets', true, []);
    fireEvent.click(await screen.findByRole('button', { name: 'Create your first project' }));
    expect(await screen.findByRole('dialog', { name: 'Create project' })).toBeInTheDocument();
  });

  it('shows no project buttons to people who cannot create projects', async () => {
    setup('reader', '/tickets', false, []);
    await screen.findByRole('link', { name: 'Projects' });
    expect(screen.queryByRole('button', { name: 'New project' })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Create your first project' }),
    ).not.toBeInTheDocument();
  });

  it('shows Admin to instance admins', async () => {
    setup('reader', '/tickets', true);
    expect(await screen.findByRole('link', { name: 'Admin' })).toHaveAttribute('href', '/admin');
  });

  it('opens Docs places only inside Docs', async () => {
    setup('creator', '/tickets');
    await screen.findByRole('link', { name: 'Docs' });
    expect(screen.queryByRole('navigation', { name: 'Spaces' })).not.toBeInTheDocument();
  });

  it('lists the team spaces inside Docs and highlights the one you are in', async () => {
    setup('creator', '/folio/s/ing');
    for (const name of ['For you', 'My tasks', 'Favorites']) {
      expect(await screen.findByRole('link', { name: new RegExp(name) })).toBeInTheDocument();
    }
    expect(await screen.findByTitle('1 overdue or due today')).toHaveTextContent('1');
    const spaces = await screen.findByRole('navigation', { name: 'Spaces' });
    const links = await within(spaces).findAllByRole('link');
    expect(links.map((l) => l.textContent)).toEqual(['IIngeniería', '🤖AI Tools']);
    expect(links[0]).toHaveAttribute('aria-current', 'page');
    expect(links[1]).not.toHaveAttribute('aria-current');
    expect(within(spaces).getByRole('button', { name: 'New space' })).toBeInTheDocument();
  });

  it('shows Docs admins the approvals count and Docs admin', async () => {
    setup('admin', '/folio');
    expect(await screen.findByTitle('1 waiting for approval')).toHaveTextContent('1');
    expect(screen.getByRole('link', { name: 'Docs admin' })).toHaveAttribute(
      'href',
      '/folio/admin',
    );
  });

  it('hides approvals, Docs admin and new space from readers', async () => {
    setup('reader', '/folio');
    await screen.findByRole('link', { name: 'Ingeniería' });
    expect(screen.queryByRole('link', { name: /Approvals/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Docs admin' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'New space' })).not.toBeInTheDocument();
  });
});
