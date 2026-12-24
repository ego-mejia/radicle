import { createRoute } from '@tanstack/react-router';
import { FolioPrintView } from './features/folio/views/FolioPrintView';
import { FolioPublicView } from './features/folio/views/FolioPublicView';
import { PublicPlanView } from './features/planning/views/PublicPlanView';
import { rootRoute } from './routerRoot';

// What opens without an account, apart from router.tsx so it stays under 500 lines.

/** A public link: no account, no app shell. `$page` is `<id>-<slug>` within a space. */
const publicRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/pub/$token',
  component: FolioPublicView,
});

const publicPageRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/pub/$token/$page',
  component: FolioPublicView,
});

const publicPlanRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/plan/$token',
  component: PublicPlanView,
});

/** An export being printed to PDF by the worker's browser, by a short-lived token. */
const printRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/print/$token',
  component: FolioPrintView,
});

export const publicRoutes = [publicRoute, publicPageRoute, publicPlanRoute, printRoute] as const;
