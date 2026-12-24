import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useErrorMessage } from '../../../hooks/useErrorMessage';
import { useMe } from '../../../hooks/useMe';
import { useToast } from '../../../hooks/useToast';
import { agentKeys, fetchAgents } from '../../../services/api/agents';
import {
  createFlow,
  fetchFlows,
  fetchFlowVersion,
  flowKeys,
  publishFlowVersion,
  type Flow,
} from '../../../services/api/flows';
import type { ProjectRole } from '../../../services/api/types';
import { useWords } from '../../flows/hooks/useWords';
import { flowAccess } from '../../flows/lib/access';
import { slugify } from '../../flows/lib/definition';
import { freeSlug, fromSteps, starterSteps } from '../../flows/lib/starters';

const stored = (project: string) => `radicle.solver.${project}`;

/** The flow that solves the project's tickets: the one this person picked, or else one made
 * for tasks, or the first one there is. */
export function solverOf(flows: Flow[], picked: string | null): Flow | undefined {
  const ready = flows.filter((f) => f.published_version !== null && f.ticket_type !== 'draft');
  return (
    ready.find((f) => f.slug === picked) ??
    ready.find((f) => f.ticket_type === 'task') ??
    ready.find((f) => !f.ticket_type) ??
    ready[0]
  );
}

export function useSolver(project: string, role: ProjectRole | undefined) {
  const { t } = useTranslation();
  const me = useMe();
  const client = useQueryClient();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const words = useWords();
  const [picked, setPicked] = useState(() => localStorage.getItem(stored(project)));
  const flows = useQuery({
    queryKey: flowKeys.list(project),
    queryFn: () => fetchFlows(project),
  });
  const agents = useQuery({ queryKey: agentKeys.all, queryFn: fetchAgents });
  const flow = solverOf(flows.data ?? [], picked);
  const at = flow?.project ?? undefined;
  const number = flow?.published_version ?? 0;
  const version = useQuery({
    queryKey: flowKeys.version(flow?.slug ?? '', at, number),
    queryFn: () => fetchFlowVersion(flow!.slug, at, number),
    enabled: Boolean(flow),
  });
  const access = flowAccess({ project }, project, role, me);
  const name = t('flows.starter.solve.name');
  const made = (flows.data ?? []).some((f) => f.name === name);
  const pick = (slug: string) => {
    localStorage.setItem(stored(project), slug);
    setPicked(slug);
  };
  const create = useMutation({
    mutationFn: async () => {
      const first = agents.data?.find((a) => a.is_active);
      const someone = { agent: first?.handle ?? null, role: first?.role || t('flows.word.agent') };
      const flow = await createFlow({
        slug: freeSlug(
          slugify(name, 56),
          (flows.data ?? []).map((f) => f.slug),
        ),
        name,
        description: t('flows.starter.solve.about'),
        project,
        definition: fromSteps(starterSteps('solve', t), words, someone),
      });
      if (access.publish) await publishFlowVersion(flow.slug, project, 1);
      return flow;
    },
    onSuccess: ({ slug }) => {
      pick(slug);
      toast(t(access.publish ? 'planning.canvas.solver.made' : 'planning.canvas.solver.draft'));
    },
    onError: (e) => toast(errorMessage(e), 'error'),
    onSettled: () => client.invalidateQueries({ queryKey: flowKeys.all }),
  });
  return {
    flow,
    /** The ones to choose from. */
    flows: (flows.data ?? []).filter((f) => solverOf([f], null)),
    loading: flows.isPending,
    steps: version.data?.stages.length ?? null,
    pick,
    /** The template of steps, while the project has none. */
    create: access.edit && !made ? () => create.mutate() : undefined,
    creating: create.isPending || agents.isPending,
  };
}
