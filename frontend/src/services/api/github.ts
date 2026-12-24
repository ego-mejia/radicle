import { api, unwrap } from './client';
import type { components } from './schema';

type S = components['schemas'];

export type ProjectGitHub = S['ProjectGitHubOut'];
export type GitHubRepo = S['GitHubRepoOut'];
export type GitHubConnection = S['GitHubConnectionOut'];
export type GitHubItem = S['GitHubItemOut'];
export type GitHubWebhook = S['GitHubWebhookOut'];
export type TicketGitHub = S['TicketGitHubOut'];
export type GitHubIssue = S['GitHubIssueIn'];
export type GitHubFilter = {
  repo?: string;
  kind?: GitHubItem['kind'];
  state?: GitHubItem['state'];
  linked?: boolean;
  q?: string;
};

export const githubKeys = {
  all: ['github'] as const,
  project: (key: string) => ['github', key] as const,
  items: (key: string, filter: GitHubFilter) => ['github', key, 'items', filter] as const,
  ticket: (key: string) => ['github', 'ticket', key] as const,
};

const repoAt = (key: string, name: string) => ({ params: { path: { key, name } } });
const ticketAt = (key: string) => ({ params: { path: { key } } });
const REPO = '/api/v1/projects/{key}/repos/{name}/github';

export async function fetchProjectGitHub(key: string): Promise<ProjectGitHub> {
  return unwrap(await api.GET('/api/v1/projects/{key}/github', { params: { path: { key } } }));
}

/** On a repo already connected, it changes the token. */
export async function connectGitHub(key: string, name: string, token: string) {
  return unwrap(await api.PUT(REPO, { ...repoAt(key, name), body: { token } }));
}

export async function setIssuesToInbox(key: string, name: string, on: boolean) {
  return unwrap(await api.PATCH(REPO, { ...repoAt(key, name), body: { issues_to_inbox: on } }));
}

export async function disconnectGitHub(key: string, name: string): Promise<void> {
  unwrap(await api.DELETE(REPO, repoAt(key, name)));
}

/** Reads the repo now instead of waiting for the next two minutes. */
export async function syncGitHub(key: string, name: string): Promise<GitHubConnection> {
  return unwrap(await api.POST(`${REPO}/sync`, repoAt(key, name)));
}

/** A new address and secret for GitHub's webhook; the secret comes only this once. */
export async function newGitHubWebhook(key: string, name: string): Promise<GitHubWebhook> {
  return unwrap(await api.POST(`${REPO}/webhook`, repoAt(key, name)));
}

export async function fetchGitHubItems(
  key: string,
  filter: GitHubFilter,
  cursor?: string,
  limit = 50,
) {
  return unwrap(
    await api.GET('/api/v1/projects/{key}/github/items', {
      params: { path: { key }, query: { ...filter, cursor, limit } },
    }),
  );
}

export async function fetchTicketGitHub(key: string): Promise<TicketGitHub> {
  return unwrap(await api.GET('/api/v1/tickets/{key}/github', ticketAt(key)));
}

export async function linkGitHubItem(key: string, repo: string, number: number) {
  return unwrap(
    await api.POST('/api/v1/tickets/{key}/github', { ...ticketAt(key), body: { repo, number } }),
  );
}

export async function unlinkGitHubItem(key: string, repo: string, number: number): Promise<void> {
  unwrap(
    await api.DELETE('/api/v1/tickets/{key}/github/{repo}/{number}', {
      params: { path: { key, repo, number } },
    }),
  );
}

/** Publishes an issue on GitHub from the ticket and links it. */
export async function openGitHubIssue(key: string, body: GitHubIssue): Promise<TicketGitHub> {
  return unwrap(await api.POST('/api/v1/tickets/{key}/github/issues', { ...ticketAt(key), body }));
}
