import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { LoadFailed } from '../../../../components/ui/LoadFailed';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import { useMe } from '../../../../hooks/useMe';
import { useToast } from '../../../../hooks/useToast';
import { asTicketKey } from '../../../../lib/format';
import { agentKeys, fetchAgents } from '../../../../services/api/agents';
import { createFlow, fetchFlow, flowKeys } from '../../../../services/api/flows';
import { fetchFlowTrigger, flowTriggerKeys } from '../../../../services/api/flowTriggers';
import { fetchProjects, projectKeys } from '../../../../services/api/projects';
import { fetchSkills, skillKeys } from '../../../../services/api/skills';
import { FlowEditor } from '../../components/FlowEditor';
import { FlowLive } from '../../components/FlowLive';
import { flowAccess } from '../../lib/access';
import type { FlowSearch } from '../../lib/search';

/** What your Claude changes over MCP shows up here within a few seconds. */
const EVERY = 4000;

/** /flows/$slug?project=KEY: a project's flow, or a template without a project. With
 * `&ticket=KEY-1`, that ticket going through it, in its last run or in the one of `&run`. */
export function FlowView() {
  const { slug } = useParams({ strict: false }) as { slug: string };
  const search = useSearch({ strict: false }) as FlowSearch;
  const ticket = asTicketKey(search.ticket ?? '');
  if (ticket)
    return (
      <FlowLive
        key={`${slug}/${ticket}/${search.run ?? ''}`}
        slug={slug}
        ticket={ticket}
        run={search.run}
        map={search.map}
      />
    );
  return <Editor slug={slug} project={search.project} tab={search.tab ?? 'edit'} />;
}

type EditorProps = { slug: string; project?: string; tab: 'edit' | 'runs' };

function Editor({ slug, project, tab }: EditorProps) {
  const { t } = useTranslation();
  const me = useMe();
  const client = useQueryClient();
  const navigate = useNavigate();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const flow = useQuery({
    queryKey: flowKeys.detail(slug, project),
    queryFn: () => fetchFlow(slug, project),
    refetchInterval: (query) => (query.state.data ? EVERY : false),
  });
  const trigger = useQuery({
    queryKey: flowTriggerKeys.trigger(slug, project ?? ''),
    queryFn: () => fetchFlowTrigger(slug, project!),
    enabled: Boolean(project),
    refetchInterval: EVERY,
  });
  const agents = useQuery({ queryKey: agentKeys.all, queryFn: fetchAgents });
  const skills = useQuery({ queryKey: skillKeys.all, queryFn: fetchSkills });
  const projects = useQuery({
    queryKey: projectKeys.list(false),
    queryFn: () => fetchProjects(false),
  });
  const copy = useMutation({
    mutationFn: () =>
      createFlow({
        slug,
        name: flow.data!.name,
        description: flow.data!.description,
        ticket_type: flow.data!.ticket_type,
        project,
        based_on: slug,
      }),
    onSuccess: (made) => {
      client.setQueryData(flowKeys.detail(slug, project), made);
      void client.invalidateQueries({ queryKey: flowKeys.all });
      void navigate({ to: '/flows/$slug', params: { slug: made.slug }, search: { project } });
      toast(t('flows.template.copied', { project }));
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  });

  if (flow.isPending || agents.isPending || skills.isPending || projects.isPending)
    return <PageSpinner />;
  if (!flow.data?.definition)
    return (
      <LoadFailed
        error={flow.error}
        notFound={t('flows.notFound', { slug })}
        onRetry={() => void flow.refetch()}
      />
    );
  const role = projects.data?.find((p) => p.key === project)?.role;
  const access = flowAccess(flow.data, project, role, me);
  return (
    <FlowEditor
      // Another flow, or the project's own copy, starts over.
      key={`${flow.data.project ?? ''}/${flow.data.slug}`}
      flow={flow.data}
      project={project}
      agents={agents.data ?? []}
      skills={skills.data ?? []}
      canEdit={access.edit}
      canPublish={access.publish}
      trigger={trigger.data}
      canStart={access.trigger}
      tab={tab}
      onTab={(to) =>
        void navigate({
          to: '/flows/$slug',
          params: { slug },
          search: { project, tab: to === 'runs' ? to : undefined },
        })
      }
      onCopy={access.copy ? () => copy.mutate() : undefined}
    />
  );
}
