import { useQuery } from '@tanstack/react-query';
import { MessageCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '../../../../components/ui/EmptyState';
import { PageTitle } from '../../../../components/ui/PageTitle';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { agentKeys, fetchAgents } from '../../../../services/api/agents';
import { searchTickets, ticketKeys } from '../../../../services/api/tickets';
import { AgentCard } from '../../components/AgentCard';
import { byDepartment, openTicketsQuery, workloads } from '../../lib/work';
import * as S from './style';

/** /agents: every agent in a row, then their cards by department (ui.md, Agentes). */
export function AgentsView() {
  const { t } = useTranslation();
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
      />
      {list.length === 0 ? (
        <EmptyState plant="pot" title={t('agents.none')} />
      ) : (
        <>
          {byDepartment(list).map((dept) => (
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
