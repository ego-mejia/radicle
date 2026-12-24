import type { Cleanup, CleanupChange } from '../../../../services/api/folioCleanups';

type Named = { id: string; title: string };
const page = ({ id, title }: Named) => ({
  id,
  title,
  kind: 'page' as const,
  slug: id,
  icon: null,
  status: 'published' as const,
});

export const change = (
  action: CleanupChange['action'],
  on: Named | null,
  more: Partial<CleanupChange> = {},
): CleanupChange =>
  ({
    action,
    page: on && page(on),
    into: null,
    parent: null,
    space: null,
    title: null,
    was: on?.title ?? null,
    reason: `Why ${action}`,
    rewrites: false,
    state: 'proposed',
    error: null,
    ...more,
  }) as CleanupChange;

/** A plan with a page of each kind that waits for you. */
export const PLAN: Cleanup = {
  id: 'plan1',
  space: 'ops',
  space_name: 'Operations',
  status: 'pending',
  summary: 'Two guides say the same',
  pages: 16,
  changes: [
    change(
      'merge',
      { id: 'a', title: 'Docker guide' },
      { into: page({ id: 'b', title: 'Docker rules' }) as CleanupChange['into'], rewrites: true },
    ),
    change('trash', { id: 'c', title: 'test' }),
    change('rename', { id: 'd', title: 'notas mtg' }, { title: 'Meeting of December 18' }),
  ],
  proposed_by: 'atlas',
  decided_by: null,
  created_at: '2026-12-24T10:00:00Z',
  decided_at: null,
  comment: null,
  can_decide: true,
};
