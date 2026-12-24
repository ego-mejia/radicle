import type { GitHubItem } from '../../../services/api/github';

export type GitHubSearch = {
  repo?: string;
  kind?: GitHubItem['kind'];
  state?: GitHubItem['state'];
  /** With a ticket, or without one. */
  linked?: 'yes' | 'no';
};

const oneOf = <T extends string>(value: unknown, options: readonly T[]) =>
  options.find((option) => option === value);

/** The filters of the GitHub tab, as its address keeps them. */
export function githubSearch(search: Record<string, unknown>): GitHubSearch {
  return {
    repo: typeof search.repo === 'string' && search.repo ? search.repo : undefined,
    kind: oneOf(search.kind, ['issue', 'pr']),
    state: oneOf(search.state, ['open', 'closed', 'merged']),
    linked: oneOf(search.linked, ['yes', 'no']),
  };
}
