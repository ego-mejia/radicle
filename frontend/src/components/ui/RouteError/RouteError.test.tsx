import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ThemeModeProvider } from '../../../contexts/ThemeModeContext';
import { ToastProvider } from '../../../contexts/ToastProvider';
import { ApiError, serverDown } from '../../../services/api/client';
import { RouteError } from '.';

const problem = (status: number) =>
  new ApiError({ type: 'about:blank', title: '', status, detail: '', errors: [] });

/** A one-route app whose sign-in check fails with `errors`, one per load, then passes. */
function renderRoute(errors: unknown[], Page = () => <p>Board</p>) {
  const router = createRouter({
    routeTree: createRootRoute({
      component: Page,
      beforeLoad: () => {
        const error = errors.shift();
        if (error) throw error;
      },
    }),
    history: createMemoryHistory({ initialEntries: ['/'] }),
    defaultErrorComponent: RouteError,
  });
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <ThemeModeProvider>
        <ToastProvider>
          <RouterProvider router={router} />
        </ToastProvider>
      </ThemeModeProvider>
    </QueryClientProvider>,
  );
}

describe('RouteError', () => {
  it('says Radicle is not answering while the database is down, and Retry loads the page', async () => {
    renderRoute([problem(503)]);
    expect(await screen.findByText('Radicle is not answering right now.')).toBeInTheDocument();
    expect(screen.queryByText('Something went wrong!')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Board')).toBeInTheDocument();
  });

  it('keeps a bug in the page apart from the server being down', async () => {
    const Broken = () => {
      throw new TypeError("Cannot read properties of undefined (reading 'key')");
    };
    renderRoute([], Broken);
    expect(await screen.findByText('Something went wrong. Try again.')).toBeInTheDocument();
    expect(screen.queryByText('Radicle is not answering right now.')).not.toBeInTheDocument();
  });

  it('counts server errors and lost connections as the server being down', () => {
    expect(serverDown(problem(503))).toBe(true);
    expect(serverDown(problem(500))).toBe(true);
    expect(serverDown(problem(404))).toBe(false);
    expect(serverDown(new TypeError('Failed to fetch'))).toBe(true);
    expect(serverDown(new TypeError('Load failed'))).toBe(true);
    expect(serverDown(new Error('boom'))).toBe(false);
  });
});
