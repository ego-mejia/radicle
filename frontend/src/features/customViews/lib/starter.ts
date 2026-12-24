import type { ViewDraft } from '../../../services/api/customViews';

const LATE = 'category != done AND due < startOfDay()';

/** Where a new view starts: what was closed, who did it and what is late. */
export const starter = (title: string, late: string): ViewDraft => ({
  title,
  description: '',
  range: 'week',
  query: null,
  blocks: [
    { type: 'tiles', metrics: ['closed', 'late', 'on_time', 'hours'] },
    { type: 'bars', metric: 'closed', split: 'kind' },
    { type: 'barlist', by: 'assignee', metric: 'closed' },
    { type: 'list', title: late, query: LATE },
  ],
});
