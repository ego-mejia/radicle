import type {
  GitHubConnection,
  GitHubItem,
  GitHubRepo,
  ProjectGitHub,
} from '../../../services/api/github';

export const CONNECTION: GitHubConnection = {
  full_name: 'monica/shop',
  private: true,
  login: 'monica',
  broad: false,
  issues_to_inbox: true,
  webhook: false,
  synced_at: '2026-12-24T10:00:00Z',
  problem: null,
  problem_detail: null,
};

export const REPO: GitHubRepo & { connection: GitHubConnection } = {
  name: 'shop',
  full_name: 'monica/shop',
  connection: CONNECTION,
};

export const HERE: ProjectGitHub = { host: 'github.com', webhooks: false, repos: [REPO] };

export const ISSUE: GitHubItem = {
  repo: 'shop',
  full_name: 'monica/shop',
  number: 90,
  kind: 'issue',
  state: 'open',
  title: 'The cart loses its coupon',
  url: 'https://github.com/monica/shop/issues/90',
  author: 'monica',
  draft: false,
  branch: null,
  base: null,
  opened_at: '2026-12-24T09:00:00Z',
  changed_at: '2026-12-24T09:00:00Z',
  closed_at: null,
  tickets: [],
};

export const PR: GitHubItem = {
  ...ISSUE,
  number: 91,
  kind: 'pr',
  state: 'merged',
  title: 'Keep the coupon',
  url: 'https://github.com/monica/shop/pull/91',
  branch: 'fix/pa-4-coupon',
  base: 'main',
  tickets: [{ key: 'PA-4', title: 'API de pagos', status: { name: 'Done', category: 'done' } }],
};
