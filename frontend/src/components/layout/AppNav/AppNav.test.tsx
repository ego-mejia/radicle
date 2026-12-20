import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { folioKeys } from '../../../services/api/folio';
import { ME, makeClient, mockFetch, renderWithProviders } from '../../../test/renderWithProviders';
import { AppNav } from '.';

const PROJECTS = [{ key: 'RAD', name: 'Radicle', role: 'admin', archived: false }];

type Role = 'admin' | 'creator' | 'reader' | null;

function setup(role: Role, path = '/tickets', instanceAdmin = false) {
  const folio = role && { handle: 'luis', display_name: 'Luis', kind: 'human', role };
  mockFetch({
    'GET /api/v1/folio/me': folio ? { status: 200, body: folio } : { status: 404, body: {} },
    'GET /api/v1/projects': { status: 200, body: { items: PROJECTS } },
  });
  const client = makeClient({ ...ME, is_instance_admin: instanceAdmin });
  client.setQueryData(folioKeys.me, folio);
  renderWithProviders(<AppNav open={false} onClose={() => {}} />, client, path);
}

describe('AppNav', () => {
  it('is one sidebar for the whole app: Tickets, Docs, projects and saved views', async () => {
    setup('reader');
    const aside = await screen.findByRole('complementary');
    expect(within(aside).getByRole('link', { name: /Gumball Factory/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Tickets' })).toHaveAttribute('href', '/tickets');
    expect(screen.getByRole('link', { name: 'Docs' })).toHaveAttribute('href', '/folio');
    expect(screen.getByRole('link', { name: 'Projects' })).toHaveAttribute('href', '/');
    expect(await screen.findByRole('link', { name: /Radicle/ })).toHaveAttribute(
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

  it('shows Admin to instance admins', async () => {
    setup('reader', '/tickets', true);
    expect(await screen.findByRole('link', { name: 'Admin' })).toHaveAttribute('href', '/admin');
  });
});
