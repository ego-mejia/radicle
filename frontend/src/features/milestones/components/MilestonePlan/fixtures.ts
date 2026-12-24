import type { MilestonePlan } from '../../../../services/api/milestonePlans';

const doc = (text: string) => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
});

export const PAGE = {
  id: '11111111-1111-4111-8111-111111111111',
  kind: 'page',
  title: 'Plan of V1',
  slug: 'plan-of-v1',
  icon: null,
};

export const NO_PLAN = {
  project: 'PA',
  milestone: 'V1',
  state: 'none',
  page: null,
  url: null,
  validated: null,
  validated_version: null,
  draft: null,
  changes: [],
  submission_id: null,
  can_write: true,
  can_validate: false,
  history: [],
} as unknown as MilestonePlan;

const FIRST = {
  number: 1,
  by: 'Mónica',
  author: 'Lupa',
  note: 'First version',
  at: '2026-12-20T10:00:00Z',
  validated: true,
};

export const DRAFT = {
  ...NO_PLAN,
  state: 'draft',
  page: PAGE,
  draft: { content_json: doc('No lost emails'), content_md: '', by: 'Lupa', at: FIRST.at },
  can_validate: true,
} as unknown as MilestonePlan;

export const VALIDATED = {
  ...DRAFT,
  state: 'validated',
  validated: { ...DRAFT.draft },
  validated_version: FIRST,
  draft: null,
  can_validate: false,
  history: [FIRST],
} as unknown as MilestonePlan;

export const CHANGED = {
  ...VALIDATED,
  draft: {
    content_json: doc('With retries'),
    content_md: '',
    by: 'Lupa',
    at: FIRST.at,
    note: 'It lost some',
  },
  changes: [
    { op: 'equal', block: doc('Why').content[0] },
    {
      op: 'equal',
      block: {
        type: 'heading',
        attrs: { level: 2 },
        content: [{ type: 'text', text: 'Decisions' }],
      },
    },
    { op: 'removed', block: doc('No lost emails').content[0] },
    { op: 'added', block: doc('With retries').content[0] },
  ],
  can_validate: true,
} as unknown as MilestonePlan;
