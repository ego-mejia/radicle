import type { QueryClient } from '@tanstack/react-query';
import { createRoute, redirect } from '@tanstack/react-router';
import { InviteView } from './features/auth/views/InviteView';
import { LoginView } from './features/auth/views/LoginView';
import { SetupView } from './features/auth/views/SetupView';
import { AppPage } from './pages/AppPage';
import { AuthPage } from './pages/AuthPage';
import { rootRoute, str } from './routerRoot';
import { authKeys, fetchMe, fetchSetupStatus } from './services/api/auth';
import { isApiError } from './services/api/client';

// Signing in and the shell every signed-in page lives in, apart from router.tsx so it stays
// under 500 lines.

async function needsSetup(queryClient: QueryClient): Promise<boolean> {
  const status = await queryClient.fetchQuery({
    queryKey: authKeys.setup,
    queryFn: fetchSetupStatus,
    staleTime: 0,
  });
  return status.needs_setup;
}

const authLayout = createRoute({
  getParentRoute: () => rootRoute,
  id: 'auth',
  component: AuthPage,
});

const setupRoute = createRoute({
  getParentRoute: () => authLayout,
  path: '/setup',
  component: SetupView,
  beforeLoad: async ({ context }) => {
    if (!(await needsSetup(context.queryClient))) throw redirect({ to: '/login' });
  },
});

const inviteRoute = createRoute({
  getParentRoute: () => authLayout,
  path: '/invite/$token',
  component: InviteView,
});

const loginRoute = createRoute({
  getParentRoute: () => authLayout,
  path: '/login',
  component: LoginView,
  validateSearch: (search: Record<string, unknown>): { next?: string; sso_error?: string } => ({
    next: str(search.next),
    sso_error: str(search.sso_error),
  }),
  beforeLoad: async ({ context }) => {
    if (await needsSetup(context.queryClient)) throw redirect({ to: '/setup' });
  },
});

/** Its pages need a session. */
export const appLayout = createRoute({
  getParentRoute: () => rootRoute,
  id: 'app',
  component: AppPage,
  beforeLoad: async ({ context, location }) => {
    try {
      await context.queryClient.ensureQueryData({ queryKey: authKeys.me, queryFn: fetchMe });
    } catch (error) {
      if (!isApiError(error, 401)) throw error;
      if (await needsSetup(context.queryClient)) throw redirect({ to: '/setup' });
      throw redirect({ to: '/login', search: { next: location.href } });
    }
  },
});

export const authRoutes = authLayout.addChildren([setupRoute, loginRoute, inviteRoute]);
