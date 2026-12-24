import { useQuery } from '@tanstack/react-query';
import { createLink } from '@tanstack/react-router';
import { MessageCircle, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ButtonLink } from '../../../../components/ui/Button';
import { EmptyState } from '../../../../components/ui/EmptyState';
import { PageTitle } from '../../../../components/ui/PageTitle';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { useMe } from '../../../../hooks/useMe';
import { agentKeys, fetchAgents } from '../../../../services/api/agents';
import { searchTickets, ticketKeys } from '../../../../services/api/tickets';
import { AgentCard } from '../../components/AgentCard';
import { AgentFigure } from '../../components/AgentFigure';
import { ImportButton } from '../../components/ImportButton';
import { departmentOf } from '../../lib/role';
import { byDepartment, openTicketsQuery, workloads } from '../../lib/work';
import * as S from './style';

const MemberLink = createLink(S.Member);

/** /agents: every agent in a row, then their cards by department (ui.md, Agentes). */
export function AgentsView() {
  const { t } = useTranslation();
  const me = useMe();
  const { data: agents, isPending } = useQuery({ queryKey: agentKeys.all, queryFn: fetchAgents });
  const handles = (agents ?? []).map((a) => a.handle);
  const q = openTicketsQuery(handles);
  const { data: tickets } = useQuery({
    queryKey: ticketKeys.search(q),
    queryFn: () => searchTickets(q, undefined, 200),
    enabled: handles.length > 0,
  });
  const work = workloads(tickets?.items ?? []);

  if (isPending) return <PageSpinner />;
  const list = agents ?? [];
  const busy = list.filter((a) => work.get(a.handle)?.now).length;
  const pending = list.reduce((n, a) => n + a.prompts_pending, 0);
  const newAgent = me.is_instance_admin && (
    <ButtonLink to="/admin" search={{ tab: 'agents' }} variant="primary">
      <Plus aria-hidden />
      {t('agents.new')}
    </ButtonLink>
  );

  return (
    <S.Page>
      <PageTitle
        title={t('agents.title')}
        subtitle={[
          t('agents.count', { count: list.length }),
          t('agents.busy', { count: busy }),
          pending ? t('agents.pending', { count: pending }) : null,
        ]
          .filter(Boolean)
          .join(' · ')}
        actions={
          <S.Actions>
            <ImportButton />
            {newAgent}
          </S.Actions>
        }
      />
      {list.length === 0 ? (
        <EmptyState plant="pot" title={t('agents.none')} />
      ) : (
        <>
          <S.Lineup aria-label={t('agents.lineup')} data-tour="agents.team">
            {list.map((agent) => (
              <MemberLink
                key={agent.handle}
                to="/agents/$handle"
                params={{ handle: agent.handle }}
                search={{}}
              >
                <AgentFigure
                  color={agent.color}
                  sprout={agent.sprout}
                  role={agent.role}
                  size={72}
                  expression={work.get(agent.handle)?.now ? 'thinking' : 'idle'}
                />
                <b>{agent.display_name}</b>
                <small>
                  {work.get(agent.handle)?.now ? t('agents.working') : t('agents.free')}
                </small>
              </MemberLink>
            ))}
          </S.Lineup>
          {byDepartment(list, (a) => departmentOf(t, a)).map((dept) => (
            <S.Department key={dept.name || '-'} aria-label={dept.name || t('agents.noDepartment')}>
              <h2>
                {dept.name || t('agents.noDepartment')}
                <small>{t('agents.count', { count: dept.agents.length })}</small>
              </h2>
              <S.Grid>
                {dept.agents.map((agent) => (
                  <AgentCard key={agent.handle} agent={agent} work={work.get(agent.handle)} />
                ))}
              </S.Grid>
            </S.Department>
          ))}
        </>
      )}
      <S.Note>
        <MessageCircle aria-hidden size={18} />
        <span>{t('agents.chatNote')}</span>
      </S.Note>
    </S.Page>
  );
}
