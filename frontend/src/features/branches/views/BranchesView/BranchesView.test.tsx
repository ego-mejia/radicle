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
import type { ProjectBranches } from '../../../../services/api/branches';
import { PROJECT } from '../../../../test/fixtures';
import { makeClient, mockFetch } from '../../../../test/renderWithProviders';
import { CONNECTION } from '../../../github/test/fixtures';
import { branchesSearch } from '../../lib/branches';
import { BRANCHES, REPO } from '../../test/fixtures';
import { BranchesView } from '.';

const SYNC = '/api/v1/projects/PA/repos/shop/github/sync';

function open(found: ProjectBranches, at = '/p/PA/branches', permissions = ['ticket.edit']) {
  const calls = mockFetch({
    'GET /api/v1/projects/PA': { status: 200, body: { ...PROJECT, permissions } },
    'GET /api/v1/projects/PA/branches': { status: 200, body: found },
    [`POST ${SYNC}`]: { status: 200, body: CONNECTION },
  });
  const root = createRootRoute();
  // The same ids as in the app, which the view reads its address from.
  const app = createRoute({ getParentRoute: () => root, id: 'app' });
  const tab = createRoute({
    getParentRoute: () => app,
    path: '/p/$key/branches',
    component: BranchesView,
    validateSearch: branchesSearch,
  });
  const router = createRouter({
    routeTree: root.addChildren([app.addChildren([tab])]),
    history: createMemoryHistory({ initialEntries: [at] }),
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

describe('BranchesView', () => {
  it('shows the figures and the branches, with what each one allows', async () => {
    open(BRANCHES);
    expect(await screen.findByText('1 of 3')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'PA-4' })).toHaveAttribute('href', '/t/PA-4');
    expect(screen.getByText('2 more branches, without changes in 30 days.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Pay with the wallet' }));
    expect(screen.getByText('Draw the button')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Update from its base' })).toBeInTheDocument();
  });

  it('keeps in its address that you only want yours', async () => {
    open(BRANCHES);
    expect(await screen.findByText('Keep the coupon')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Mine' }));
    await waitFor(() => expect(screen.queryByText('Keep the coupon')).toBeNull());
    expect(screen.getByText('Pay with the wallet')).toBeInTheDocument();
  });

  it('says when none is yours', async () => {
    const groups = REPO.groups.map((g) => ({
      ...g,
      rows: g.rows.map((r) => ({ ...r, mine: false })),
    }));
    open({ ...BRANCHES, repos: [{ ...REPO, groups }] }, '/p/PA/branches?who=mine');
    expect(await screen.findByText(/No branch is yours/)).toBeInTheDocument();
  });

  it('reads the repos now', async () => {
    const calls = open(BRANCHES);
    fireEvent.click(await screen.findByRole('button', { name: 'Read now' }));
    await waitFor(() => expect(calls.some((c) => c.path === SYNC)).toBe(true));
  });

  it('gives what to paste so an agent tells how it goes', async () => {
    const none = { ...REPO, connected: false, full_name: null, synced_at: null, groups: [] };
    open({ repos: [none], blocks: [] });
    expect(await screen.findByRole('link', { name: 'Connect GitHub' })).toHaveAttribute(
      'href',
      '/p/PA/github',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Ask your agent' }));
    expect(await screen.findByText(/with report_branches, from Radicle's MCP/)).toBeInTheDocument();
  });

  it('sends you to Context when the project has no repos', async () => {
    open({ repos: [], blocks: [] });
    expect(await screen.findByRole('link', { name: 'Go to Context' })).toHaveAttribute(
      'href',
      '/p/PA/context',
    );
  });
});
