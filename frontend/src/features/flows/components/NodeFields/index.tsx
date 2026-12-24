import { Plus, X } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Textarea } from '../../../../components/ui/Input';
import type { Agent } from '../../../../services/api/agents';
import type { Skill } from '../../../../services/api/skills';
import { AgentFigure } from '../../../agents/components/AgentFigure';
import type { Stage } from '../../lib/definition';
import * as S from './style';

type Props = {
  stage: Stage;
  agents: Agent[];
  skills: Skill[];
  readOnly: boolean;
  onPatch: (patch: Partial<Stage>, typing?: string) => void;
};

/** What a step says inside its node: who does it, with which skills and how. */
export function NodeFields({ stage, agents, skills, readOnly, onPatch }: Props) {
  const { t } = useTranslation();
  const instructions = useId();
  const working = agents.filter((a) => a.is_active || a.handle === stage.agent);
  const left = skills.filter((s) => !stage.skills.includes(s.slug));
  const pick = (a: Agent) =>
    onPatch(
      a.handle === stage.agent
        ? { agent: null, role: stage.role || a.role || null }
        : { agent: a.handle, role: a.role || stage.role },
    );
  return (
    <S.Fields>
      <S.Label>{t('flows.node.agent')}</S.Label>
      {working.length ? (
        <S.Agents role="group" aria-label={t('flows.node.agent')}>
          {working.map((a) => (
            <S.Agent
              key={a.handle}
              type="button"
              title={a.role ? `${a.display_name}, ${a.role}` : a.display_name}
              aria-label={a.display_name}
              aria-pressed={a.handle === stage.agent}
              disabled={readOnly}
              onClick={() => pick(a)}
            >
              <AgentFigure color={a.color} sprout={a.sprout} role={a.role} size={30} />
            </S.Agent>
          ))}
        </S.Agents>
      ) : (
        <S.Empty>{t('flows.node.noAgents')}</S.Empty>
      )}
      <S.Label>{t('flows.node.skills')}</S.Label>
      <S.Skills>
        {stage.skills.map((slug) => (
          <S.Skill key={slug}>
            <span>{slug}</span>
            {!readOnly && (
              <button
                type="button"
                aria-label={t('flows.node.removeSkill', { skill: slug })}
                onClick={() => onPatch({ skills: stage.skills.filter((s) => s !== slug) })}
              >
                <X aria-hidden />
              </button>
            )}
          </S.Skill>
        ))}
        {!readOnly && left.length > 0 && (
          <S.AddSkill>
            <Plus aria-hidden />
            {t('flows.node.addSkill')}
            <select
              aria-label={t('flows.node.addSkill')}
              value=""
              onChange={(e) => onPatch({ skills: [...stage.skills, e.target.value] })}
            >
              <option value="" disabled />
              {left.map((s) => (
                <option key={s.slug} value={s.slug}>
                  {s.name}
                </option>
              ))}
            </select>
          </S.AddSkill>
        )}
        {!stage.skills.length && (readOnly || !left.length) && (
          <S.Empty>{t('flows.node.noSkills')}</S.Empty>
        )}
      </S.Skills>
      <S.Label as="label" htmlFor={instructions}>
        {t('flows.node.instructions')}
      </S.Label>
      <Textarea
        id={instructions}
        rows={4}
        maxLength={4000}
        value={stage.instructions}
        placeholder={t('flows.node.instructionsHint')}
        readOnly={readOnly}
        onChange={(e) => onPatch({ instructions: e.target.value }, `do-${stage.key}`)}
      />
    </S.Fields>
  );
}
