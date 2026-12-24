import { QueryClientProvider } from '@tanstack/react-query';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ThemeModeProvider } from '../../../../contexts/ThemeModeContext';
import { makeClient, mockFetch } from '../../../../test/renderWithProviders';
import { planRow } from '../../test/fixtures';
import { PublicPlanView } from '.';

function open(token: string) {
  const root = createRootRoute();
  const route = createRoute({
    getParentRoute: () => root,
    path: '/plan/$token',
    component: PublicPlanView,
  });
  const router = createRouter({
    routeTree: root.addChildren([route]),
    history: createMemoryHistory({ initialEntries: [`/plan/${token}`] }),
  });
  return render(
    <QueryClientProvider client={makeClient(null)}>
      <ThemeModeProvider>
        <RouterProvider router={router} />
      </ThemeModeProvider>
    </QueryClientProvider>,
  );
}

describe('PublicPlanView', () => {
  it('shows the table without anything to change', async () => {
    mockFetch({
      'GET /api/v1/planning/pub/abc': {
        status: 200,
        body: {
          name: 'Plan Q1',
          columns: ['lead', 'end'],
          rows: [{ ...planRow('RAD', 'Radicle'), project_color: 'red', lead: 'Mónica' }],
          updated_at: '2026-12-23T18:00:00Z',
        },
      },
    });
    open('abc');
    expect(await screen.findByRole('heading', { name: 'Plan Q1' })).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /Radicle/ })).toHaveTextContent('MónicaJan 31, 2027');
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByRole('combobox')).toBeNull();
  });

  it('says that a revoked link does not work', async () => {
    mockFetch({});
    open('gone');
    expect(await screen.findByText("This link doesn't work")).toBeInTheDocument();
  });
});
