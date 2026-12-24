import { api, unwrap } from './client';
import type { components } from './schema';

type S = components['schemas'];

export type CalibratedEstimate = S['CalibratedEstimateOut'];
export type EstimateProposal = S['EstimateProposalOut'];
export type NewEstimate = {
  hours: number;
  area?: string;
  type?: 'task' | 'bug';
  tag?: string[];
};

export const estimateKeys = {
  proposals: ['estimate-proposals'] as const,
  // Under the tickets prefix: a ticket that closes changes the calibration.
  calibrated: (project: string, estimate: NewEstimate) =>
    ['tickets', 'calibrated-estimate', project, estimate] as const,
};

/** Proposed estimates waiting for you (RAD-190). */
export async function fetchEstimateProposals(): Promise<EstimateProposal[]> {
  return unwrap(await api.GET('/api/v1/estimate-proposals'));
}

export async function decideEstimate(key: string, approve: boolean): Promise<EstimateProposal> {
  return unwrap(
    await api.POST('/api/v1/tickets/{key}/estimate-proposal/decide', {
      params: { path: { key } },
      body: { approve },
    }),
  );
}

/** What closed tickets say about an estimate, before the ticket exists. */
export async function fetchCalibratedEstimate(
  key: string,
  query: NewEstimate,
): Promise<CalibratedEstimate> {
  return unwrap(
    await api.GET('/api/v1/projects/{key}/calibrated-estimate', {
      params: { path: { key }, query },
    }),
  );
}
