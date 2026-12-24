import { createLink } from '@tanstack/react-router';
import { FlaskConical, Puzzle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../../../../components/ui/Badge';
import { relativeTime } from '../../../../lib/format';
import type { Agent } from '../../../../services/api/agents';
import type { Skill } from '../../../../services/api/skills';
import { AgentFigure } from '../../../agents/components/AgentFigure';
import { skillState, STATE_TONE } from '../../lib/status';
import { KindIcon } from '../KindIcon';
import * as S from './style';

const CardLink = createLink(S.Card);

/** One skill in the catalog: state, last tests, project and the agents that load it. */
export function SkillCard({ skill, agents }: { skill: Skill; agents: Agent[] }) {
  const { t } = useTranslation();
  const state = skillState(skill);
  const using = agents.filter((agent) => skill.agents.includes(agent.handle));
  const latest = skill.latest;
  const tested = latest?.tests_total != null;
  const green = tested && latest?.tests_passed === latest?.tests_total;
  return (
    <CardLink to="/skills/$slug" params={{ slug: skill.slug }} $state={state}>
      <S.Head>
        <S.Icon>{skill.kind ? <KindIcon kind={skill.kind} /> : <Puzzle aria-hidden />}</S.Icon>
        <div>
          <b>{skill.name}</b>
          <code>
            {skill.slug}/{latest ? ` · v${latest.number}` : ''}
          </code>
        </div>
        <Badge tone={STATE_TONE[state]}>
          {t(`skills.state.${state}`, { n: skill.approved_version })}
        </Badge>
      </S.Head>
      {skill.description && <S.Text>{skill.description}</S.Text>}
      <S.Row>
        <Badge tone={!tested ? 'neutral' : green ? 'accent' : 'warning'}>
          <FlaskConical aria-hidden size={12} />
          {tested
            ? t('skills.card.tests', { n: latest?.tests_passed, count: latest?.tests_total ?? 0 })
            : t('skills.card.untested')}
        </Badge>
        {skill.project && <Badge mono>{skill.project}</Badge>}
        {skill.pack && <Badge>{skill.pack}</Badge>}
      </S.Row>
      <S.Row>
        <S.Figures aria-label={t('skills.agents')}>
          {using.map((agent) => (
            <AgentFigure
              key={agent.handle}
              color={agent.color}
              sprout={agent.sprout}
              role={agent.role}
              size={26}
            />
          ))}
          {using.length === 0 && <small>{t('skills.nobody')}</small>}
        </S.Figures>
        <small>{relativeTime(skill.updated_at)}</small>
      </S.Row>
    </CardLink>
  );
}
