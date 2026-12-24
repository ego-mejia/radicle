import { createLink, Link } from '@tanstack/react-router';
import { CircleCheck, Clock } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../../../../components/ui/Badge';
import { useMe } from '../../../../hooks/useMe';
import type { Agent } from '../../../../services/api/agents';
import { roleOf } from '../../lib/role';
import type { Workload } from '../../lib/work';
import { AgentFigure } from '../AgentFigure';
import { AgentSwitch } from '../AgentSwitch';
import * as S from './style';

const NameLink = createLink(S.Name);
const FactLink = createLink(S.Fact);

type Props = { agent: Agent; work: Workload | undefined };

/** One agent on the Agents page: who it is, what it is on, and its four facts. */
export function AgentCard({ agent, work }: Props) {
  const { t } = useTranslation();
  const me = useMe();
  const to = '/agents/$handle' as const;
  const params = { handle: agent.handle };
  const facts = [
    ['prompt', t('agents.facts.prompt'), agent.prompt_in_use ? `v${agent.prompt_in_use}` : '—'],
    [
      'permissions',
      t('agents.facts.permissions'),
      agent.mcp_tools === null ? t('agents.allTools') : String(agent.mcp_tools.length),
    ],
    ['tasks', t('agents.facts.tasks'), String(agent.tasks_enabled)],
    ['tickets', t('agents.facts.tickets'), String(work?.open ?? 0)],
  ] as const;
  return (
    <S.Card aria-label={agent.display_name}>
      <S.Head>
        <AgentFigure color={agent.color} sprout={agent.sprout} role={agent.role} size={44} />
        <div>
          <NameLink to={to} params={params} search={{}}>
            {agent.display_name}
          </NameLink>
          <S.Role>{[roleOf(t, agent), `@${agent.handle}`].filter(Boolean).join(' · ')}</S.Role>
        </div>
        <S.Pending>
          {agent.prompts_pending > 0 && (
            <Badge tone="warning">
              {t('agents.promptPending', { count: agent.prompts_pending })}
            </Badge>
          )}
          {me.is_instance_admin && <AgentSwitch agent={agent} />}
        </S.Pending>
      </S.Head>
      {agent.builtin && (
        <S.Builtin>
          <Badge tone="accent">{t('agents.builtin')}</Badge>
        </S.Builtin>
      )}
      <S.Now>
        {work?.now ? (
          <>
            <Clock aria-hidden />
            <span>
              {t('agents.workingOn')}{' '}
              <Link to="/t/$key" params={{ key: work.now.key }}>
                {work.now.key}
              </Link>{' '}
              · {work.now.title}
            </span>
          </>
        ) : (
          <>
            <CircleCheck aria-hidden />
            <span>{agent.is_active ? t('agents.free') : t('agents.inactive')}</span>
          </>
        )}
      </S.Now>
      <S.Facts>
        {facts.map(([tab, label, value]) => (
          <FactLink key={tab} to={to} params={params} search={{ tab }}>
            <span>{label}</span>
            <b>{value}</b>
          </FactLink>
        ))}
      </S.Facts>
    </S.Card>
  );
}
