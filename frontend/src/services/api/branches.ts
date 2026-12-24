import type { Block } from '../../components/blocks/types';
import { api, unwrap } from './client';
import type { components } from './schema';

type S = components['schemas'];

export type ProjectBranches = Omit<S['ProjectBranchesOut'], 'blocks'> & { blocks: Block[] };
export type RepoBranches = S['RepoBranchesOut'];
export type BranchPart = S['BranchPartOut'];
export type BranchChange = S['BranchLinkIn'];
export type NewPull = S['BranchPullIn'];
/** A branch by its name, and the name of its repo in the project's Context. */
export type BranchRef = { repo: string; branch: string };

export const branchKeys = {
  all: ['branches'] as const,
  project: (key: string, lang: string) => ['branches', key, lang] as const,
};

const at = (key: string) => ({ params: { path: { key } } });
const BRANCHES = '/api/v1/projects/{key}/branches';

/** The branches of the project's repos, and the same as blocks of the kit in that language. */
export async function fetchBranches(key: string, lang: 'en' | 'es'): Promise<ProjectBranches> {
  return unwrap(
    await api.GET(BRANCHES, { params: { path: { key }, query: { lang } } }),
  ) as ProjectBranches;
}

/** Which ticket it is for, and its stage. What is left out stays. */
export async function changeBranch(key: string, body: BranchChange): Promise<void> {
  unwrap(await api.PATCH(BRANCHES, { ...at(key), body }));
}

/** Drops what was said of it. On GitHub nothing changes. */
export async function forgetBranch(key: string, query: BranchRef): Promise<void> {
  unwrap(await api.DELETE(BRANCHES, { params: { path: { key }, query } }));
}

/** Brings the new commits of its base, on GitHub. */
export async function updateBranch(key: string, body: BranchRef): Promise<void> {
  unwrap(await api.POST(`${BRANCHES}/update`, { ...at(key), body }));
}

export async function openPull(key: string, body: NewPull): Promise<void> {
  unwrap(await api.POST(`${BRANCHES}/pull`, { ...at(key), body }));
}
