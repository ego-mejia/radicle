import { Link } from '@tanstack/react-router';
import { Puzzle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../../../../../../components/ui/Badge';
import type { Skill } from '../../../../../../services/api/skills';
import { KindIcon } from '../../../../../skills/components/KindIcon';
import { Icon } from '../../../../../skills/components/SkillCard/style';
import { Switch } from '../../../TasksTab/style';
import * as S from './style';

type Props = {
  skill: Skill;
  agent: string;
  on: boolean;
  disabled: boolean;
  onChange: (on: boolean) => void;
};

/** One skill, on or off for the agent with a click anywhere on its card. */
export function SkillToggle({ skill, agent, on, disabled, onChange }: Props) {
  const { t } = useTranslation();
  return (
    <li>
      <S.Card $on={on} $still={disabled}>
        <S.Head>
          <Icon>{skill.kind ? <KindIcon kind={skill.kind} /> : <Puzzle aria-hidden />}</Icon>
          <div>
            <Link to="/skills/$slug" params={{ slug: skill.slug }}>
              {skill.slug}
            </Link>
            <small>
              {skill.kind ? t(`skills.packs.kind.${skill.kind}`) : t('agents.skills.noKind')}
            </small>
          </div>
          <Switch
            aria-label={t('skills.assign', { name: agent }) + `: ${skill.slug}`}
            checked={on}
            disabled={disabled}
            onChange={(e) => onChange(e.target.checked)}
          />
        </S.Head>
        {skill.description && <p>{skill.description}</p>}
        <S.Chips>
          {!skill.allowed ? (
            <Badge tone="warning">{t('agents.skills.off')}</Badge>
          ) : skill.approved_version ? (
            <Badge>v{skill.approved_version}</Badge>
          ) : (
            <Badge tone="warning">{t('agents.skills.notApproved')}</Badge>
          )}
          {skill.project && <Badge mono>{skill.project}</Badge>}
          {skill.pack && <Badge>{skill.pack}</Badge>}
        </S.Chips>
      </S.Card>
    </li>
  );
}
