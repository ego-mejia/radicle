// What a view asks for (RAD-178), as radicle/docket/services/view_spec.py defines it: the
// blocks with figures say which ones, never their values. The app and the views in the chat
// build with these.

import type { Block, BlockType } from './types';

export type ViewRange = 'week' | 'month';
export type SpecType = Exclude<BlockType, 'confirm' | 'visuals'>;
export type BlockSpec = { type: SpecType; only?: ViewRange; title?: string } & Record<
  string,
  unknown
>;
/** A view worked out: `blocks` has one per block of `spec` that shows in its range. */
export type ComposedView = {
  title: string;
  description: string;
  range: ViewRange;
  subtitle: string;
  query: string | null;
  spec: BlockSpec[];
  blocks: Block[];
};

export const METRICS = ['closed', 'created', 'open', 'late', 'on_time', 'hours'] as const;
export const FLOWS = ['closed', 'created', 'hours'] as const;
export const BY = ['assignee', 'area', 'project', 'milestone', 'type', 'priority', 'tag'] as const;
export const SPLITS = ['kind', 'area', 'project', 'type', 'priority'] as const;
export const PERIODS = ['day', 'week', 'month'] as const;
export const MAX_BLOCKS = 20;

/** What a new block asks for until someone changes it. The other blocks say something a person
 * or an agent wrote, so they come from the chat. */
export const NEW_BLOCKS: BlockSpec[] = [
  { type: 'tiles', metrics: ['closed', 'late', 'on_time', 'hours'] },
  { type: 'bars', metric: 'closed', split: 'kind' },
  { type: 'line', metric: 'closed', x: 'week' },
  { type: 'barlist', by: 'assignee', metric: 'closed' },
  { type: 'table', rows: 'assignee', columns: ['closed', 'late', 'hours'] },
  { type: 'list', query: 'category != done AND due < startOfDay()' },
  { type: 'note', text: '' },
];

/** Each block of the view with the drawing it got, or none when it is for the other range. */
export function pairBlocks(view: Pick<ComposedView, 'spec' | 'blocks' | 'range'>) {
  let next = 0;
  return view.spec.map((spec, index) => {
    const shown = !spec.only || spec.only === view.range;
    return { spec, index, block: shown ? view.blocks[next++] : undefined };
  });
}
