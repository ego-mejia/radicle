import type { BlockSpec, ComposedView } from '../../../components/blocks/spec';
import type { CustomView, CustomViewSummary } from '../../../services/api/customViews';

export const SPEC: BlockSpec[] = [
  { type: 'tiles', metrics: ['closed', 'late'] },
  { type: 'list', title: 'Late', query: 'due < startOfDay()' },
  { type: 'note', text: 'Only of this week', only: 'week' },
];

export const PROGRESS: ComposedView = {
  title: 'My progress',
  description: 'What we closed',
  range: 'week',
  subtitle: 'Dec 18 to Dec 24',
  query: 'project = PA',
  spec: SPEC,
  blocks: [
    { type: 'tiles', items: [{ label: 'Closed', value: 13 }] },
    { type: 'list', title: 'Late', tickets: [{ key: 'PA-4', title: 'Ship the search' }] },
    { type: 'note', text: 'Only of this week' },
  ],
};

export const SUMMARY: CustomViewSummary = {
  id: 'v1',
  title: 'My progress',
  description: 'What we closed',
  owner: { handle: 'luis', display_name: 'Luis', kind: 'human' },
  mine: true,
  range: 'week',
  block_types: ['tiles', 'list', 'note'],
  shared_with: [],
  updated_at: '2026-12-24T10:00:00Z',
};

export const SAVED: CustomView = { ...PROGRESS, view: SUMMARY };

/** What the server answers to the blocks it is sent: a figure per block. */
export const composed = (body: unknown): ComposedView => {
  const { blocks, range } = body as { blocks: BlockSpec[]; range: 'week' | 'month' };
  const shown = blocks.filter((b) => !b.only || b.only === range);
  return {
    ...PROGRESS,
    range,
    spec: blocks,
    subtitle: range === 'month' ? 'Nov 27 to Dec 24' : PROGRESS.subtitle,
    blocks: shown.map((b) => ({ type: 'note', text: `drawn ${b.type}` })),
  };
};
