import type { QueryClient } from '@tanstack/react-query';
import { createRoute, createRouter } from '@tanstack/react-router';
import { AdminView } from './features/admin/views/AdminView';
import { agentTab, type AgentTab } from './features/agents/lib/tabs';
import { AgentView } from './features/agents/views/AgentView';
import { AgentsView } from './features/agents/views/AgentsView';
import { ApprovalsView } from './features/approvals/views/ApprovalsView';
import { NotebookView } from './features/notebook/views/NotebookView';
import { PlanningView } from './features/planning/views/PlanningView';
import { PromptsView } from './features/prompts/views/PromptsView';
import { flowSearch } from './features/flows/lib/search';
import { FlowsView } from './features/flows/views/FlowsView';
import { FlowView } from './features/flows/views/FlowView';
import { SkillView } from './features/skills/views/SkillView';
import { SkillsView } from './features/skills/views/SkillsView';
import { LinkChatView } from './features/integrations/views/LinkChatView';
import { BoardSettingsView } from './features/board/views/BoardSettingsView';
import { BoardView } from './features/board/views/BoardView';
import { BacklogView } from './features/sprints/views/BacklogView';
import { TimelineView } from './features/timeline/views/TimelineView';
import { ReportsView } from './features/reports/views/ReportsView';
import { HelpView } from './features/help/views/HelpView';
import { InboxView } from './features/inbox/views/InboxView';
import { CustomViewsView } from './features/customViews/views/CustomViewsView';
import { CustomViewView } from './features/customViews/views/CustomViewView';
import { NewViewView } from './features/customViews/views/NewViewView';
import { DashboardsView } from './features/dashboards/views/DashboardsView';
import { DashboardView } from './features/dashboards/views/DashboardView';
import { ProjectSummaryView } from './features/dashboards/views/ProjectSummaryView';
import { ListView } from './features/list/views/ListView';
import { ContextView } from './features/context/views/ContextView';
import { branchesSearch } from './features/branches/lib/branches';
import { BranchesView } from './features/branches/views/BranchesView';
import { githubSearch } from './features/github/lib/search';
import { GitHubView } from './features/github/views/GitHubView';
import { MilestoneView } from './features/milestones/views/MilestoneView';
import { MilestonesView } from './features/milestones/views/MilestonesView';
import { MyTicketsView } from './features/mytickets/views/MyTicketsView';
import { TicketsView, type TicketsScope } from './features/mytickets/views/TicketsView';
import { ProfileView } from './features/profile/views/ProfileView';
import { UiKitView } from './features/uiKit/views/UiKitView';
import { ProjectsView } from './features/projects/views/ProjectsView';
import { SettingsView } from './features/settings/views/SettingsView';
import { TemplateEditorView } from './features/templates/views/TemplateEditorView';
import { TicketPageView } from './features/tickets/views/TicketPageView';
import { RouteError } from './components/ui/RouteError';
import { folioRouteTree } from './features/folio/routes';
import { appLayout, authRoutes } from './routerAuth';
import { publicRoutes } from './routerPublic';
import { rootRoute, str } from './routerRoot';

export type { FolioSearchParams } from './features/folio/routes';

export type BoardSearch = {
  type?: string;
  area?: string;
  milestone?: string;
  assignee?: string;
  tag?: string;
  t?: string;
  board?: string;
  qf?: string;
  lane?: string;
};

const boardSearch = (search: Record<string, unknown>): BoardSearch => ({
  type: str(search.type),
  area: str(search.area),
  milestone: str(search.milestone),
  assignee: str(search.assignee),
  tag: str(search.tag),
  t: str(search.t),
  board: str(search.board),
  qf: str(search.qf),
  lane: str(search.lane),
});

const projectsRoute = createRoute({
  getParentRoute: () => appLayout,
  path: '/',
  component: ProjectsView,
});

const boardRoute = createRoute({
  getParentRoute: () => appLayout,
  path: '/p/$key/board',
  component: BoardView,
  validateSearch: boardSearch,
});

const boardSettingsRoute = createRoute({
  getParentRoute: () => appLayout,
  path: '/p/$key/boards/$id',
  component: BoardSettingsView,
});

const backlogRoute = createRoute({
  getParentRoute: () => appLayout,
  path: '/p/$key/backlog',
  component: BacklogView,
  validateSearch: (search: Record<string, unknown>): { board?: string; t?: string } => ({
    board: str(search.board),
    t: str(search.t),
  }),
});

const timelineRoute = createRoute({
  getParentRoute: () => appLayout,
  path: '/p/$key/timeline',
  component: TimelineView,
  validateSearch: (
    search: Record<string, unknown>,
  ): { q?: string; group?: string; zoom?: string; t?: string } => ({
    q: str(search.q),
    group: str(search.group),
    zoom: str(search.zoom),
    t: str(search.t),
  }),
});

type ReportSearch = {
  type?: string;
  board?: string;
  sprint?: string;
  milestone?: string;
  area?: string;
  from?: string;
  to?: string;
  field?: string;
  interval?: string;
  by?: string;
};

const reportsRoute = createRoute({
  getParentRoute: () => appLayout,
  path: '/p/$key/reports',
  component: ReportsView,
  validateSearch: (search: Record<string, unknown>): ReportSearch => ({
    type: str(search.type),
    board: str(search.board),
    sprint: str(search.sprint),
    milestone: str(search.milestone),
    area: str(search.area),
    from: str(search.from),
    to: str(search.to),
    field: str(search.field),
    interval: str(search.interval),
    by: str(search.by),
  }),
});

const dashboardsRoute = createRoute({
  getParentRoute: () => appLayout,
  path: '/dashboards',
  component: DashboardsView,
});

const dashboardRoute = createRoute({
  getParentRoute: () => appLayout,
  path: '/d/$id',
  component: DashboardView,
});

const uiKitRoute = createRoute({
  getParentRoute: () => appLayout,
  path: '/components',
  component: UiKitView,
  // p: the project whose data the blocks show (RAD-202).
  validateSearch: (search: Record<string, unknown>): { p?: string } => ({ p: str(search.p) }),
});

const helpRoute = createRoute({
  getParentRoute: () => appLayout,
  path: '/help',
  component: HelpView,
  // tour: one someone made, to play on arrival (RAD-211).
  validateSearch: (search: Record<string, unknown>): { tour?: string } => ({
    tour: str(search.tour),
  }),
});

const customViewsRoute = createRoute({
  getParentRoute: () => appLayout,
  path: '/views',
  component: CustomViewsView,
});

const newViewRoute = createRoute({
  getParentRoute: () => appLayout,
  path: '/views/new',
  component: NewViewView,
});

const customViewRoute = createRoute({
  getParentRoute: () => appLayout,
  path: '/views/$id',
  component: CustomViewView,
});

const summaryRoute = createRoute({
  getParentRoute: () => appLayout,
  path: '/p/$key/summary',
  component: ProjectSummaryView,
});

const inboxRoute = createRoute({
  getParentRoute: () => appLayout,
  path: '/p/$key/inbox',
  component: InboxView,
  validateSearch: (
    search: Record<string, unknown>,
  ): {
    tab?: string;
    classification?: string;
    origin?: string;
    sort?: string;
    view?: string;
    t?: string;
  } => ({
    tab: str(search.tab),
    classification: str(search.classification),
    origin: str(search.origin),
    sort: str(search.sort),
    view: str(search.view),
    t: str(search.t),
  }),
});

const listRoute = createRoute({
  getParentRoute: () => appLayout,
  path: '/p/$key/list',
  component: ListView,
  validateSearch: (
    search: Record<string, unknown>,
  ): { q?: string; t?: string; f?: string; g?: string } => ({
    q: str(search.q),
    t: str(search.t),
    f: str(search.f),
    g: str(search.g),
  }),
});

const milestonesRoute = createRoute({
  getParentRoute: () => appLayout,
  path: '/p/$key/milestones',
  component: MilestonesView,
});

const milestoneRoute = createRoute({
  getParentRoute: () => appLayout,
  path: '/p/$key/milestones/$name',
  component: MilestoneView,
  validateSearch: (search: Record<string, unknown>): { tab?: 'load' | 'plan' } =>
    search.tab === 'load' || search.tab === 'plan' ? { tab: search.tab } : {},
});

const contextRoute = createRoute({
  getParentRoute: () => appLayout,
  path: '/p/$key/context',
  component: ContextView,
});

const branchesRoute = createRoute({
  getParentRoute: () => appLayout,
  path: '/p/$key/branches',
  component: BranchesView,
  validateSearch: branchesSearch,
});

const githubRoute = createRoute({
  getParentRoute: () => appLayout,
  path: '/p/$key/github',
  component: GitHubView,
  validateSearch: githubSearch,
});

const settingsRoute = createRoute({
  getParentRoute: () => appLayout,
  path: '/p/$key/settings',
  component: SettingsView,
  validateSearch: (search: Record<string, unknown>): { tab?: string } => ({ tab: str(search.tab) }),
});

const ticketRoute = createRoute({
  getParentRoute: () => appLayout,
  path: '/t/$key',
  component: TicketPageView,
});

const ticketsRoute = createRoute({
  getParentRoute: () => appLayout,
  path: '/tickets',
  component: TicketsView,
  validateSearch: (search: Record<string, unknown>): { scope?: TicketsScope; t?: string } => ({
    scope: search.scope === 'mine' ? 'mine' : undefined,
    t: str(search.t),
  }),
});

const myTicketsRoute = createRoute({
  getParentRoute: () => appLayout,
  path: '/me/tickets',
  component: MyTicketsView,
  validateSearch: (search: Record<string, unknown>): { t?: string } => ({ t: str(search.t) }),
});

const profileRoute = createRoute({
  getParentRoute: () => appLayout,
  path: '/me',
  component: ProfileView,
});

const linkChatRoute = createRoute({
  getParentRoute: () => appLayout,
  path: '/integrations/link',
  validateSearch: (search: Record<string, unknown>): { token?: string } => ({
    token: typeof search.token === 'string' ? search.token : undefined,
  }),
  component: LinkChatView,
});

const agentsRoute = createRoute({
  getParentRoute: () => appLayout,
  path: '/agents',
  component: AgentsView,
});

const agentRoute = createRoute({
  getParentRoute: () => appLayout,
  path: '/agents/$handle',
  component: AgentView,
  validateSearch: (search: Record<string, unknown>): { tab?: AgentTab } => ({
    tab: agentTab(search.tab),
  }),
});

const approvalsRoute = createRoute({
  getParentRoute: () => appLayout,
  path: '/approvals',
  component: ApprovalsView,
});

const notebookRoute = createRoute({
  getParentRoute: () => appLayout,
  path: '/notebook',
  component: NotebookView,
  validateSearch: (search: Record<string, unknown>): { tab?: 'closed' } => ({
    tab: search.tab === 'closed' ? 'closed' : undefined,
  }),
});

const planningRoute = createRoute({
  getParentRoute: () => appLayout,
  path: '/planning',
  component: PlanningView,
  // p: the chosen project keys, like RAD,VG; none means all of them (RAD-187).
  // view: a saved projects table (RAD-188). m: the canvas's milestone, RAD/v0.2.0 (RAD-199).
  validateSearch: (
    search: Record<string, unknown>,
  ): { p?: string; tab?: string; view?: string; m?: string } => ({
    p: str(search.p),
    m: str(search.m),
    tab: str(search.tab),
    view: str(search.view),
  }),
});

const promptsRoute = createRoute({
  getParentRoute: () => appLayout,
  path: '/prompts',
  component: PromptsView,
  validateSearch: (search: Record<string, unknown>): { agent?: string } => ({
    agent: typeof search.agent === 'string' ? search.agent : undefined,
  }),
});

const skillsRoute = createRoute({
  getParentRoute: () => appLayout,
  path: '/skills',
  component: SkillsView,
  validateSearch: (search: Record<string, unknown>): { tab?: string; pack?: string } => ({
    tab: str(search.tab),
    pack: str(search.pack),
  }),
});

const skillRoute = createRoute({
  getParentRoute: () => appLayout,
  path: '/skills/$slug',
  component: SkillView,
});

const flowsRoute = createRoute({
  getParentRoute: () => appLayout,
  path: '/flows',
  component: FlowsView,
  // p: the project whose flows show, or `templates` for the ones everyone sees (RAD-115).
  validateSearch: (search: Record<string, unknown>): { p?: string } => ({ p: str(search.p) }),
});

const flowRoute = createRoute({
  getParentRoute: () => appLayout,
  path: '/flows/$slug',
  component: FlowView,
  validateSearch: flowSearch,
});

const adminRoute = createRoute({
  getParentRoute: () => appLayout,
  path: '/admin',
  component: AdminView,
  validateSearch: (search: Record<string, unknown>): { tab?: string } => ({ tab: str(search.tab) }),
});

const templateRoute = createRoute({
  getParentRoute: () => appLayout,
  path: '/admin/templates/$id',
  component: TemplateEditorView,
  validateSearch: (search: Record<string, unknown>): { tab?: string; type?: string } => ({
    tab: str(search.tab),
    type: str(search.type),
  }),
});

const routeTree = rootRoute.addChildren([
  ...publicRoutes,
  authRoutes,
  appLayout.addChildren([
    projectsRoute,
    boardRoute,
    boardSettingsRoute,
    backlogRoute,
    timelineRoute,
    reportsRoute,
    inboxRoute,
    dashboardsRoute,
    dashboardRoute,
    helpRoute,
    customViewsRoute,
    newViewRoute,
    customViewRoute,
    summaryRoute,
    listRoute,
    milestonesRoute,
    milestoneRoute,
    contextRoute,
    branchesRoute,
    githubRoute,
    settingsRoute,
    ticketRoute,
    ticketsRoute,
    myTicketsRoute,
    profileRoute,
    linkChatRoute,
    agentsRoute,
    agentRoute,
    approvalsRoute,
    notebookRoute,
    planningRoute,
    promptsRoute,
    skillsRoute,
    skillRoute,
    uiKitRoute,
    flowsRoute,
    flowRoute,
    adminRoute,
    templateRoute,
  ]),
  folioRouteTree,
]);

export function createAppRouter(queryClient: QueryClient) {
  return createRouter({
    routeTree,
    context: { queryClient },
    defaultPreload: 'intent',
    defaultPreloadStaleTime: 0,
    defaultErrorComponent: RouteError,
  });
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
