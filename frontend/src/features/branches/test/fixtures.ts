import type { BranchesBlock } from '../../../components/blocks/types';
import type { BranchPart, ProjectBranches, RepoBranches } from '../../../services/api/branches';

export const PART: BranchPart = {
  branch: 'feat/pa-4-wallet',
  title: 'The wallet button',
  base: 'feat/v1-wave-1',
  state: 'working',
  stage: 'dev',
  stage_chosen: false,
  active: true,
  on_github: true,
  url: 'https://github.com/monica/shop/tree/feat/pa-4-wallet',
  ahead: 2,
  behind: 3,
  added: 120,
  removed: 8,
  checks: null,
  review: null,
  conflicts: false,
  commits: [
    {
      sha: '0a6b76d74966b498cecc9f26fc24ab483292d493',
      message: 'Draw the button',
      author: 'monica',
      at: '2026-12-24T10:00:00Z',
    },
  ],
  changed_at: '2026-12-24T10:00:00Z',
  by: null,
  pull: null,
  pull_draft: { title: 'Pay with the wallet (PA-4)', body: '- Draw the button' },
};

/** What an agent told of a branch that isn't on GitHub yet. */
export const SAID: BranchPart = {
  ...PART,
  branch: 'fix/coupon',
  title: 'Keep the coupon',
  base: 'main',
  on_github: false,
  url: null,
  ahead: null,
  behind: null,
  commits: [],
  by: { handle: 'claude', display_name: 'Claude', kind: 'agent' } as BranchPart['by'],
  pull_draft: null,
};

const row = { stage: 'dev', state: 'working', active: true, added: 120, removed: 8 } as const;
const group = { pull: null, ahead: null, behind: null, merged: false, waiting: [], more: 0 };

export const REPO: RepoBranches = {
  repo: 'shop',
  full_name: 'monica/shop',
  trunk: 'main',
  connected: true,
  private: false,
  login: 'monica',
  synced_at: '2026-12-24T10:00:00Z',
  problem: null,
  older: 2,
  groups: [
    {
      ...group,
      base: 'feat/v1-wave-1',
      trunk: false,
      milestone: 'V1',
      wave: 1,
      done: 1,
      total: 3,
      rows: [
        {
          ...row,
          mine: true,
          ticket: {
            key: 'PA-4',
            title: 'Pay with the wallet',
            status: { name: 'In Progress', category: 'in_progress' },
          },
          parts: [PART],
        },
      ],
    },
    {
      ...group,
      base: 'main',
      trunk: true,
      milestone: null,
      wave: null,
      done: 0,
      total: 1,
      rows: [{ ...row, mine: false, ticket: null, parts: [SAID] }],
    },
  ],
};

const drawnPart = ({ branch, base, title, state, stage, url, ahead, behind }: BranchPart) => ({
  ...{ branch, base, title, state, stage, url, ahead, behind },
  pull: null,
  active: true,
});
const drawnRow = { state: 'working', stage: 'dev', added: 120, removed: 8 } as const;

export const DRAWING: BranchesBlock = {
  type: 'branches',
  trunk: 'main',
  bases: [
    {
      branch: 'feat/v1-wave-1',
      detail: 'V1 · Wave 1',
      merged: false,
      done: 1,
      total: 3,
      rows: [{ ...drawnRow, key: 'PA-4', title: 'Pay with the wallet', parts: [drawnPart(PART)] }],
      waiting: ['PA-9'],
    },
    {
      branch: 'main',
      merged: false,
      done: 0,
      total: 1,
      rows: [{ ...drawnRow, key: null, title: 'Keep the coupon', parts: [drawnPart(SAID)] }],
    },
  ],
};

export const BRANCHES: ProjectBranches = {
  repos: [REPO],
  blocks: [{ type: 'tiles', items: [{ label: 'Merged', value: '1 of 3' }] }, DRAWING],
};
