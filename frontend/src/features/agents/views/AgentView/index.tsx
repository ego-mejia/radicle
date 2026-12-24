import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { ChevronRight, CircleCheck, Clock } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '../../../../components/ui/EmptyState';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { Tabs } from '../../../../components/ui/Tabs';
import { agentKeys, fetchAgent } from '../../../../services/api/agents';
import { isApiError } from '../../../../services/api/client';
import { useMe } from '../../../../hooks/useMe';
import { searchTickets, ticketKeys } from '../../../../services/api/tickets';
import { AgentFigure } from '../../components/AgentFigure';
import { AgentSwitch } from '../../components/AgentSwitch';
import { HistoryTab } from '../../components/HistoryTab';
import { PermissionsTab } from '../../components/PermissionsTab';
import { PromptTab } from '../../components/PromptTab';
import { ShareButton } from '../../components/ShareButton';
import { SkillsTab } from '../../components/SkillsTab';
import { SproutPicker } from '../../components/SproutPicker';
import { TasksTab } from '../../components/TasksTab';
import { TicketsTab } from '../../components/TicketsTab';
import { WorkTab } from '../../components/WorkTab';
import { departmentOf, roleOf } from '../../lib/role';
import { type AgentTab, OF_NO_PROJECT, tabsOf } from '../../lib/tabs';
import * as S from './style';

/** /agents/$handle: the agent's page, with its prompt, skills, permissions, tasks,
 * tickets and what changed in it. */
export function AgentView() {
  const { t } = useTranslation();
  const me = useMe();
  const { handle } = useParams({ from: '/app/agents/$handle' });
  const search = useSearch({ from: '/app/agents/$handle' });
  const navigate = useNavigate({ from: '/agents/$handle' });
  const { data: agent, error } = useQuery({
    queryKey: agentKeys.detail(handle),
    queryFn: () => fetchAgent(handle),
  });
  const q = `assignee = ${handle} AND category != done ORDER BY updated DESC`;
  const { data: open } = useQuery({
    queryKey: ticketKeys.search(q),
    queryFn: () => searchTickets(q, undefined, 100),
  });

  if (isApiError(error, 404)) return <EmptyState plant="pot" title={t('agents.notFound')} />;
  if (!agent) return <PageSpinner />;
  const tickets = open?.items ?? [];
  const tabs = tabsOf(agent);
  const tab = search.tab && tabs.includes(search.tab) ? search.tab : tabs[0]!;
  const now = tickets.find((ticket) => ticket.status.category === 'in_progress');
  const sub = [
    roleOf(t, agent),
    departmentOf(t, agent),
    agent.prompt_in_use ? t('agents.promptVersion', { n: agent.prompt_in_use }) : null,
    `@${agent.handle}`,
  ].filter(Boolean);

  return (
    <S.Page>
      <S.Crumbs aria-label={t('nav.breadcrumb')}>
        <Link to="/agents">{t('agents.title')}</Link>
        <ChevronRight aria-hidden />
        <span>{agent.display_name}</span>
      </S.Crumbs>
      <S.Head>
        <AgentFigure
          color={agent.color}
          sprout={agent.sprout}
          role={agent.role}
          size={64}
          expression={now ? 'thinking' : 'idle'}
        />
        <div>
          <h1>{agent.display_name}</h1>
          <p>{sub.join(' · ')}</p>
          <S.Now>
            {now ? <Clock aria-hidden /> : <CircleCheck aria-hidden />}
            {now ? (
              <span>
                {t('agents.workingOn')}{' '}
                <Link to="/t/$key" params={{ key: now.key }}>
                  {now.key}
                </Link>{' '}
                · {now.status.name}
              </span>
            ) : (
              <span>{agent.is_active ? t('agents.free') : t('agents.inactive')}</span>
            )}
          </S.Now>
          {agent.builtin && (
            <S.Builtin>
              {t(
                OF_NO_PROJECT.includes(agent.handle)
                  ? 'agents.builtinNoteWhole'
                  : 'agents.builtinNote',
                { name: agent.display_name },
              )}
            </S.Builtin>
          )}
          {me.is_instance_admin && <SproutPicker agent={agent} />}
        </div>
        <S.Actions>
          {me.is_instance_admin && <AgentSwitch agent={agent} showState />}
          <ShareButton kind="agent" id={agent.handle} name={agent.display_name} />
        </S.Actions>
      </S.Head>
      <Tabs<AgentTab>
        label={t('agents.tabs.label')}
        value={tab}
        onChange={(next) => void navigate({ search: { tab: next }, replace: true })}
        tabs={tabs.map((id) => ({
          id,
          label: t(`agents.tabs.${id}`),
          count: id === 'tickets' ? tickets.length : undefined,
        }))}
      />
      <div role="tabpanel" aria-label={t(`agents.tabs.${tab}`)}>
        {tab === 'work' && <WorkTab handle={agent.handle} />}
        {tab === 'prompt' && <PromptTab agent={agent} />}
        {tab === 'skills' && <SkillsTab agent={agent} />}
        {tab === 'permissions' && <PermissionsTab agent={agent} />}
        {tab === 'tasks' && <TasksTab agent={agent} tickets={tickets} />}
        {tab === 'tickets' && <TicketsTab handle={agent.handle} />}
        {tab === 'history' && <HistoryTab handle={agent.handle} />}
      </div>
    </S.Page>
  );
}
