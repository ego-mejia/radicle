import { api, unwrap } from './client';

export const planningKeys = {
  // Under the tickets prefix so ticket changes anywhere refresh the progress.
  data: (projects: string[]) => ['tickets', 'planning', projects.join(',')] as const,
};

/** Milestones and open sprints of these projects; none means every project you can see. */
export async function fetchPlanning(projects: string[]) {
  return unwrap(
    await api.GET('/api/v1/planning', {
      params: { query: { projects: projects.length ? projects.join(',') : undefined } },
    }),
  );
}
