import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Badge } from '../../../../components/ui/Badge';
import { relativeTime } from '../../../../lib/format';
import { agentKeys, fetchAgents } from '../../../../services/api/agents';
import type { SkillDetail } from '../../../../services/api/skills';
import { AgentFigure } from '../../../agents/components/AgentFigure';
import * as S from './style';

const TONE = {
  draft: 'neutral',
  in_review: 'warning',
  approved: 'accent',
  rejected: 'danger',
} as const;

/** The skill's versions and the agents that load it. */
export function SkillSide({ skill }: { skill: SkillDetail }) {
  const { t } = useTranslation();
  const { data: agents = [] } = useQuery({ queryKey: agentKeys.all, queryFn: fetchAgents });
  const using = agents.filter((agent) => skill.agents.includes(agent.handle));
  return (
    <S.Side>
      <section aria-label={t('skills.agents')}>
        <h3>{t('skills.agents')}</h3>
        <S.Rows>
          {using.map((agent) => (
            <li key={agent.handle}>
              <AgentFigure color={agent.color} size={28} />
              <div>
                {agent.display_name}
                <small>{agent.role}</small>
              </div>
            </li>
          ))}
          {using.length === 0 && <small>{t('skills.nobody')}</small>}
        </S.Rows>
      </section>
      <section aria-label={t('skills.versions')}>
        <h3>{t('skills.versions')}</h3>
        <S.Rows>
          {skill.versions.map((v) => (
            <li key={v.number}>
              <b>v{v.number}</b>
              <div>
                {v.note || t('skills.noNote')}
                <small>
                  {relativeTime(v.created_at)}
                  {v.created_by ? ` · @${v.created_by}` : ''}
                </small>
              </div>
              <Badge tone={TONE[v.status]}>{t(`skills.status.${v.status}`)}</Badge>
            </li>
          ))}
        </S.Rows>
      </section>
    </S.Side>
  );
}
