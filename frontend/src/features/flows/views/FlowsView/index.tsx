import { useQuery } from '@tanstack/react-query';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../components/ui/Button';
import { EmptyState } from '../../../../components/ui/EmptyState';
import { LoadFailed } from '../../../../components/ui/LoadFailed';
import { PageTitle } from '../../../../components/ui/PageTitle';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { useMe } from '../../../../hooks/useMe';
import { agentKeys, fetchAgents } from '../../../../services/api/agents';
import { fetchFlows, flowKeys } from '../../../../services/api/flows';
import { fetchProjects, projectKeys } from '../../../../services/api/projects';
import { AskClaude } from '../../components/AskClaude';
import { FlowCard } from '../../components/FlowCard';
import { NewFlow } from '../../components/NewFlow';
import * as S from './style';

/** The value of `?p=` for the templates everyone sees. */
const SHARED = 'templates';

/** /flows (RAD-115): a project's flows and the templates it can start from. */
export function FlowsView() {
  const { t } = useTranslation();
  const { p } = useSearch({ strict: false }) as { p?: string };
  const navigate = useNavigate();
  const me = useMe();
  const [creating, setCreating] = useState(false);
  const projects = useQuery({
    queryKey: projectKeys.list(false),
    queryFn: () => fetchProjects(false),
  });
  const list = projects.data ?? [];
  const current = p === SHARED ? undefined : (list.find((x) => x.key === p) ?? list[0]);
  const project = current?.key;
  const flows = useQuery({
    queryKey: flowKeys.list(project),
    queryFn: () => fetchFlows(project),
    enabled: projects.isSuccess,
  });
  const agents = useQuery({ queryKey: agentKeys.all, queryFn: fetchAgents });

  if (projects.isPending || flows.isPending) return <PageSpinner />;
  if (!flows.data)
    return (
      <LoadFailed
        error={flows.error}
        notFound={t('flows.list.failed')}
        onRetry={() => void flows.refetch()}
      />
    );
  const writes = current
    ? current.role === 'member' || current.role === 'admin'
    : me.is_instance_admin;
  const own = flows.data.filter((f) => f.project);
  const shared = flows.data.filter((f) => !f.project);
  const start = (
    <Button variant="primary" onClick={() => setCreating(true)} data-tour="flows.new">
      <Plus aria-hidden />
      {t('flows.new.button')}
    </Button>
  );
  return (
    <S.Page>
      <PageTitle
        title={t('flows.title')}
        subtitle={t('flows.subtitle')}
        actions={writes && start}
      />
      <S.Chips role="group" aria-label={t('nav.projects')}>
        {list.map((x) => (
          <S.Chip
            key={x.key}
            type="button"
            aria-pressed={x.key === project}
            onClick={() => void navigate({ to: '/flows', search: { p: x.key } })}
          >
            <S.Key>{x.key}</S.Key>
            {x.name}
          </S.Chip>
        ))}
        <S.Chip
          type="button"
          aria-pressed={!project}
          onClick={() => void navigate({ to: '/flows', search: { p: SHARED } })}
        >
          {t('flows.list.templates')}
        </S.Chip>
      </S.Chips>
      {writes && <AskClaude project={project} />}
      {project &&
        (own.length ? (
          <S.Grid aria-label={t('flows.list.own', { project })}>
            {own.map((f) => (
              <FlowCard key={f.slug} flow={f} project={project} />
            ))}
          </S.Grid>
        ) : (
          <EmptyState
            plant="pot"
            title={t('flows.list.none', { project })}
            text={t('flows.list.noneHelp')}
            action={writes && start}
          />
        ))}
      {(shared.length > 0 || !project) && (
        <S.Section aria-label={t('flows.list.templates')}>
          <h2>{t('flows.list.templates')}</h2>
          <p>{t(shared.length ? 'flows.list.templatesHelp' : 'flows.list.noTemplates')}</p>
          <S.Grid>
            {shared.map((f) => (
              <FlowCard key={f.slug} flow={f} project={project} />
            ))}
          </S.Grid>
        </S.Section>
      )}
      {creating && (
        <NewFlow
          project={project}
          flows={flows.data}
          agents={agents.data ?? []}
          onClose={() => setCreating(false)}
        />
      )}
    </S.Page>
  );
}
