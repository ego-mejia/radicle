import { useTranslation } from 'react-i18next';
import { Badge } from '../../../../components/ui/Badge';
import type { PackSkill } from '../../../../services/api/skillPacks';
import * as S from './style';

const TONE = {
  partial: 'neutral',
  medium: 'neutral',
  high: 'warning',
  critical: 'danger',
} as const;

/** What the automatic review found in a skill; nothing when it found little, and a warning when
 * nobody reviewed it. */
export function RiskNote({ skill }: { skill: Pick<PackSkill, 'risk' | 'found'> }) {
  const { t } = useTranslation();
  if (skill.risk === 'unknown') return <Badge tone="warning">{t('skills.link.unreviewed')}</Badge>;
  if (!(skill.risk in TONE)) return null;
  const risk = skill.risk as keyof typeof TONE;
  const name = <Badge tone={TONE[risk]}>{t(`skills.packs.risk.${risk}`)}</Badge>;
  if (!skill.found.length) return name;
  return (
    <S.Risk>
      <summary>{name}</summary>
      <ul>
        {skill.found.map((f) => (
          <li key={f}>{t(`skills.packs.found.${f}`, { defaultValue: f.replaceAll('_', ' ') })}</li>
        ))}
      </ul>
    </S.Risk>
  );
}
