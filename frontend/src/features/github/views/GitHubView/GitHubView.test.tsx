import { QueryClientProvider } from '@tanstack/react-query';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ThemeModeProvider } from '../../../../contexts/ThemeModeContext';
import { ToastProvider } from '../../../../contexts/ToastProvider';
import type { ProjectGitHub } from '../../../../services/api/github';
import { PROJECT } from '../../../../test/fixtures';
import { makeClient, mockFetch } from '../../../../test/renderWithProviders';
import { githubSearch } from '../../lib/search';
import { HERE, ISSUE } from '../../test/fixtures';
import { GitHubView } from '.';

const ITEMS = '/api/v1/projects/PA/github/items';

function open(here: ProjectGitHub, permissions = ['ticket.edit', 'project.settings']) {
  const calls = mockFetch({
    'GET /api/v1/projects/PA': { status: 200, body: { ...PROJECT, permissions } },
    'GET /api/v1/projects/PA/github': { status: 200, body: here },
    [`GET ${ITEMS}`]: { status: 200, body: { items: [ISSUE], next_cursor: null } },
  });
  const root = createRootRoute();
  // The same ids as in the app, which the view reads its address from.
  const app = createRoute({ getParentRoute: () => root, id: 'app' });
  const tab = createRoute({
    getParentRoute: () => app,
    path: '/p/$key/github',
    component: GitHubView,
    validateSearch: githubSearch,
  });
  const router = createRouter({
    routeTree: root.addChildren([app.addChildren([tab])]),
    history: createMemoryHistory({ initialEntries: ['/p/PA/github'] }),
  });
  render(
    <QueryClientProvider client={makeClient()}>
      <ThemeModeProvider>
        <ToastProvider>
          <RouterProvider router={router as never} />
        </ToastProvider>
      </ThemeModeProvider>
    </QueryClientProvider>,
  );
  return calls;
}

describe('GitHubView', () => {
  it('sends you to Context when the project has no repo on GitHub', async () => {
    open({ ...HERE, repos: [] });
    expect(await screen.findByText('This project has no repo on github.com yet')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Go to Context' })).toHaveAttribute(
      'href',
      '/p/PA/context',
    );
  });

  it('asks a project admin for the token, and nobody else', async () => {
    const waiting = { ...HERE, repos: [{ ...HERE.repos[0]!, connection: null }] };
    open(waiting, ['ticket.edit']);
    expect(await screen.findByText('A project admin connects it from here.')).toBeInTheDocument();
    expect(screen.queryByLabelText('Token')).toBeNull();
  });

  it('filters the list and keeps the filters in the address', async () => {
    const calls = open(HERE);
    expect(await screen.findByText('The cart loses its coupon')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('State'), { target: { value: 'open' } });
    fireEvent.change(await screen.findByLabelText('Ticket'), { target: { value: 'no' } });
    await waitFor(() =>
      expect(calls.at(-1)?.path).toBe(`${ITEMS}?state=open&linked=false&limit=50`),
    );
    fireEvent.change(screen.getByLabelText('Search by title or number'), {
      target: { value: 'coupon' },
    });
    await waitFor(() => expect(calls.at(-1)?.path).toContain('q=coupon'));
  });
});
