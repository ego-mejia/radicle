import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Badge } from '../../../../components/ui/Badge';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import { useMe } from '../../../../hooks/useMe';
import { useToast } from '../../../../hooks/useToast';
import { relativeTime } from '../../../../lib/format';
import { agentKeys, fetchAgents } from '../../../../services/api/agents';
import { assignSkill, skillKeys, type SkillDetail } from '../../../../services/api/skills';
import { Switch } from '../../../agents/components/TasksTab/style';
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
  const me = useMe();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const assign = useMutation({
    mutationFn: ({ handle, on }: { handle: string; on: boolean }) =>
      assignSkill(skill.slug, handle, on),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: skillKeys.all }),
    onError: (e) => toast(errorMessage(e), 'error'),
  });
  const admin = me.is_instance_admin;
  const using = agents.filter((agent) => admin || skill.agents.includes(agent.handle));
  return (
    <S.Side>
      <section aria-label={t('skills.agents')}>
        <h3>{t('skills.agents')}</h3>
        <S.Rows>
          {using.map((agent) => (
            <li key={agent.handle}>
              <AgentFigure color={agent.color} sprout={agent.sprout} role={agent.role} size={28} />
              <div>
                {agent.display_name}
                <small>{agent.role}</small>
              </div>
              {admin && (
                <Switch
                  checked={skill.agents.includes(agent.handle)}
                  disabled={assign.isPending}
                  aria-label={t('skills.assign', { name: agent.display_name })}
                  onChange={(e) => assign.mutate({ handle: agent.handle, on: e.target.checked })}
                />
              )}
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
