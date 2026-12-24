import { useQueries, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { agentKeys, fetchAgents, fetchPromptVersions } from '../../../services/api/agents';
import {
  estimateKeys,
  fetchEstimateProposals,
  type EstimateProposal,
} from '../../../services/api/estimates';
import { fetchFolioMe, fetchSubmissions, folioKeys } from '../../../services/api/folio';
import {
  type Cleanup,
  cleanupKeys,
  fetchPendingCleanups,
} from '../../../services/api/folioCleanups';
import { fetchFlowApprovals, flowRunKeys, type FlowApproval } from '../../../services/api/flowRuns';
import { fetchSkills, skillKeys } from '../../../services/api/skills';

type Base = { id: string; title: string; who: string | null; at: string; note: string };

/** Something waiting for a person to decide (ADR 0047 D3, ADR 0049). */
export type Approval =
  | (Base & { kind: 'prompt'; handle: string; number: number })
  | (Base & { kind: 'skill'; slug: string; number: number })
  | (Base & { kind: 'docs'; submission: string })
  | (Base & { kind: 'flow'; flow: FlowApproval })
  | (Base & { kind: 'estimate'; estimate: EstimateProposal })
  | (Base & { kind: 'cleanup'; cleanup: Cleanup });

/** Proposed prompt versions, skill versions in review, new estimates (RAD-190), flow stages
 * waiting for you (RAD-114), plans to tidy your spaces (RAD-195) and, for Docs admins, pages
 * agents sent. */
export function useApprovals(): { items: Approval[]; isPending: boolean } {
  const { t } = useTranslation();
  const agents = useQuery({ queryKey: agentKeys.all, queryFn: fetchAgents });
  const skills = useQuery({ queryKey: skillKeys.all, queryFn: fetchSkills });
  const folio = useQuery({ queryKey: folioKeys.me, queryFn: fetchFolioMe, staleTime: 60_000 });
  const docsAdmin = folio.data?.role === 'admin';
  const docs = useQuery({
    queryKey: folioKeys.submissions('pending'),
    queryFn: () => fetchSubmissions('pending'),
    enabled: docsAdmin,
  });
  const flows = useQuery({ queryKey: flowRunKeys.approvals, queryFn: fetchFlowApprovals });
  const estimates = useQuery({
    queryKey: estimateKeys.proposals,
    queryFn: fetchEstimateProposals,
  });
  const cleanups = useQuery({
    queryKey: cleanupKeys.pending,
    queryFn: fetchPendingCleanups,
    enabled: Boolean(folio.data?.role),
  });
  const waiting = (agents.data ?? []).filter((a) => a.prompts_pending > 0);
  const prompts = useQueries({
    queries: waiting.map((a) => ({
      queryKey: agentKeys.prompts(a.handle),
      queryFn: () => fetchPromptVersions(a.handle),
    })),
  });

  const items: Approval[] = [];
  waiting.forEach((agent, i) => {
    for (const v of prompts[i]?.data ?? []) {
      if (v.status !== 'proposed') continue;
      items.push({
        kind: 'prompt',
        id: `prompt:${agent.handle}:${v.number}`,
        title: agent.display_name,
        who: v.proposed_by,
        at: v.created_at,
        note: v.note,
        handle: agent.handle,
        number: v.number,
      });
    }
  });
  for (const s of skills.data ?? []) {
    if (s.latest?.status !== 'in_review') continue;
    items.push({
      kind: 'skill',
      id: `skill:${s.slug}:${s.latest.number}`,
      title: s.name,
      who: s.latest.created_by,
      at: s.latest.created_at,
      note: s.latest.note,
      slug: s.slug,
      number: s.latest.number,
    });
  }
  for (const d of docsAdmin ? (docs.data ?? []) : []) {
    items.push({
      kind: 'docs',
      id: `docs:${d.id}`,
      title: d.title,
      who: d.submitted_by,
      at: d.created_at,
      note: d.change_note ?? '',
      submission: d.id,
    });
  }
  for (const f of flows.data ?? []) {
    const { step } = f;
    items.push({
      kind: 'flow',
      id: `flow:${f.ticket}:${step.number}`,
      title: `${f.ticket} · ${step.stage_name}`,
      who: step.assignee,
      at: step.finished_at ?? step.started_at ?? step.created_at,
      note: f.question ?? step.summary,
      flow: f,
    });
  }
  for (const e of estimates.data ?? []) {
    items.push({
      kind: 'estimate',
      id: `estimate:${e.ticket}`,
      title: `${e.ticket} · ${e.title}`,
      who: e.proposed_by,
      at: e.created_at,
      note: e.reason,
      estimate: e,
    });
  }
  for (const p of cleanups.data ?? []) {
    items.push({
      kind: 'cleanup',
      id: `cleanup:${p.id}`,
      title: t('approvals.cleanup.title', { count: p.changes.length, space: p.space_name }),
      who: p.proposed_by,
      at: p.created_at,
      note: p.summary,
      cleanup: p,
    });
  }
  items.sort((a, b) => b.at.localeCompare(a.at));
  const isPending = agents.isPending || skills.isPending || prompts.some((q) => q.isPending);
  return { items, isPending };
}
