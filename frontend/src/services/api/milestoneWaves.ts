import type { Block, LeafBlock, WavesBlock } from '../../components/blocks/types';
import { api, unwrap } from './client';
import type { components } from './schema';

export type MilestoneWaves = components['schemas']['MilestoneWavesOut'];
export type PlannedTicket = components['schemas']['WaveTicketOut'];
/** How far a ticket got in the flow that solves it. */
export type TicketFlow = components['schemas']['TicketFlowOut'];
/** One ticket blocks another. */
export type WaveLink = components['schemas']['WaveLinkOut'];
export type NewPlan = components['schemas']['PlanIn'];

export const waveKeys = {
  // Under the tickets prefix so ticket changes anywhere refresh the waves.
  milestone: (project: string, name: string) => ['tickets', 'waves', project, name] as const,
};

/** A milestone's tickets in waves, and the same as blocks of the kit in that language. */
export async function fetchMilestoneWaves(project: string, name: string, language: string) {
  const lang = language.startsWith('es') ? 'es' : 'en';
  return unwrap(
    await api.GET('/api/v1/projects/{key}/milestones/{name}/waves', {
      params: { path: { key: project, name }, query: { lang } },
    }),
  );
}

/** Several tickets at once, all or none: each waits for the ones before it, except the ones
 * marked `parallel` (RAD-199). */
export async function createPlan(project: string, name: string, body: NewPlan) {
  return unwrap(
    await api.POST('/api/v1/projects/{key}/milestones/{name}/tickets', {
      params: { path: { key: project, name } },
      body,
    }),
  );
}

export type WavesView = { figures: Block; waves: WavesBlock | null; load: LeafBlock[] };

/** The figures on top, the waves and the load, from the answer's blocks. */
export function wavesView(plan: MilestoneWaves): WavesView {
  const [figures, tabs] = plan.blocks as unknown as [Block, Block | undefined];
  if (tabs?.type !== 'tabs') return { figures, waves: null, load: [] };
  const [waves, load] = tabs.tabs;
  return {
    figures,
    waves: waves?.blocks.find((b): b is WavesBlock => b.type === 'waves') ?? null,
    load: load?.blocks ?? [],
  };
}
