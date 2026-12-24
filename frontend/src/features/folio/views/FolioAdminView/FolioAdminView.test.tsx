import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import {
  ME,
  makeClient,
  mockFetch,
  renderWithProviders,
} from '../../../../test/renderWithProviders';
import { folioKeys } from '../../../../services/api/folio';
import { FolioAdminView } from '.';

const admin = { handle: 'luis', display_name: 'Luis', kind: 'human', role: 'admin' };
const everyone = { id: 'g1', grantee_type: 'everyone', grantee: null, role: 'reader' };

describe('FolioAdminView', () => {
  it('lists the grants and gives a group a role', async () => {
    const calls = mockFetch({
      'GET /api/v1/folio/admin/grants': { status: 200, body: { items: [everyone] } },
      'POST /api/v1/folio/admin/grants': (_r, body) => ({
        status: 201,
        body: { id: 'g2', ...(body as object) },
      }),
    });
    const client = makeClient();
    client.setQueryData(folioKeys.me, admin);
    renderWithProviders(<FolioAdminView />, client);
    expect(await screen.findByText('Everyone')).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Search models' })).toBeNull();
    expect(screen.getByRole('combobox', { name: 'Role of Everyone' })).toHaveValue('reader');
    await userEvent.type(screen.getByLabelText('Group'), 'equipo-docs');
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
        grantee_type: 'group',
        grantee: 'equipo-docs',
        role: 'creator',
      }),
    );
  });

  it('switches to a metadata catalog', async () => {
    mockFetch({
      'GET /api/v1/folio/admin/grants': { status: 200, body: { items: [everyone] } },
      'GET /api/v1/folio/admin/audiences': {
        status: 200,
        body: {
          items: [
            {
              key: 'ingenieria',
              name: 'Ingeniería',
              description: '',
              position: 0,
              archived: false,
            },
          ],
        },
      },
    });
    const client = makeClient();
    client.setQueryData(folioKeys.me, admin);
    renderWithProviders(<FolioAdminView />, client);
    await userEvent.click(await screen.findByRole('tab', { name: 'Audiences' }));
    expect(await screen.findByText('Ingeniería')).toBeInTheDocument();
  });

  it('shows the search models to instance admins', async () => {
    mockFetch({
      'GET /api/v1/folio/admin/grants': { status: 200, body: { items: [everyone] } },
      'GET /api/v1/admin/embeddings': {
        status: 200,
        body: {
          models: [],
          active: null,
          embedded: null,
          ollama: { enabled: false, url: 'http://127.0.0.1:11434', answers: false, error: null },
        },
      },
    });
    const client = makeClient({ ...ME, is_instance_admin: true });
    client.setQueryData(folioKeys.me, admin);
    renderWithProviders(<FolioAdminView />, client);
    await userEvent.click(await screen.findByRole('tab', { name: 'Search models' }));
    const shown = await screen.findByRole('tab', { selected: true });
    expect(shown).toHaveTextContent('Search models');
    cleanup();
    renderWithProviders(<FolioAdminView />, client, '/folio/admin?tab=models');
    expect(await screen.findByRole('tab', { selected: true })).toHaveTextContent('Search models');
    expect(await screen.findByText('Model to search by meaning')).toBeInTheDocument();
  });

  it('turns away readers and creators', async () => {
    mockFetch({});
    const client = makeClient();
    client.setQueryData(folioKeys.me, { ...admin, role: 'creator' });
    renderWithProviders(<FolioAdminView />, client);
    expect(await screen.findByText(/Only Docs admins/)).toBeInTheDocument();
  });
});
