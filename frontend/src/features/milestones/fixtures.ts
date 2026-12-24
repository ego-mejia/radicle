import type { MilestoneWaves, PlannedTicket } from '../../services/api/milestoneWaves';

const row = (key: string, title: string, more: Partial<PlannedTicket> = {}): PlannedTicket => ({
  key,
  title,
  type: 'task',
  status: { name: 'To Do', category: 'todo' },
  assignee: null,
  hours: 8,
  minutes: 20,
  minutes_max: 45,
  moved: false,
  blocked_by: [],
  early: [],
  flow: null,
  version: 3,
  ...more,
});

const load = (tickets: number, minutes: number) => ({
  tickets,
  done: 0,
  hours: 8 * tickets,
  minutes,
  minutes_max: minutes * 2,
  without_minutes: 0,
});

/** Two waves of V1: PA-1 and PA-3 first, PA-2 after PA-1, moved there by hand. */
export const PLAN: MilestoneWaves = {
  project: 'PA',
  milestone: 'V1',
  current: 1,
  total: load(3, 40),
  waves: [
    {
      wave: 1,
      current: true,
      load: load(2, 20),
      tickets: [row('PA-1', 'Export the data'), row('PA-3', 'New theme', { hours: 2 })],
    },
    {
      wave: 2,
      current: false,
      load: load(1, 20),
      tickets: [row('PA-2', 'Import the data', { moved: true, blocked_by: ['PA-1'] })],
    },
  ],
  links: [{ id: 'l1', source: 'PA-1', target: 'PA-2' }],
  blocks: [
    { type: 'tiles', items: [{ label: 'With agents', value: '40 min' }] },
    {
      type: 'tabs',
      tabs: [
        {
          label: 'Waves',
          blocks: [
            {
              type: 'waves',
              waves: [
                {
                  label: 'Wave 1',
                  current: true,
                  tickets: [
                    { key: 'PA-1', title: 'Export the data', size: 8, size_label: '8 h · 20 min' },
                    { key: 'PA-3', title: 'New theme', size: 2 },
                  ],
                },
                { label: 'Wave 2', tickets: [{ key: 'PA-2', title: 'Import the data', size: 8 }] },
              ],
            },
          ],
        },
        {
          label: 'Load',
          blocks: [
            {
              type: 'barlist',
              title: 'By ticket',
              unit: 'min',
              items: [{ label: 'PA-1 Export the data', value: 20, most: 45 }],
            },
          ],
        },
      ],
    },
  ],
};
