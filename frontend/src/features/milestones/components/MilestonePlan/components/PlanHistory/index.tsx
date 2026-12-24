import { useTranslation } from 'react-i18next';
import { Badge } from '../../../../../../components/ui/Badge';
import { formatDay } from '../../../../../../lib/format';
import type { MilestonePlan } from '../../../../../../services/api/milestonePlans';
import * as S from './style';

/** Every version, who validated it and what they said. */
export function PlanHistory({ plan }: { plan: MilestonePlan }) {
  const { t } = useTranslation();
  if (!plan.history.length) return null;
  return (
    <S.Box>
      <summary>{t('milestones.plan.history', { count: plan.history.length })}</summary>
      <ol>
        {plan.history.map((v) => (
          <li key={v.number}>
            <b>v{v.number}</b>
            <span>
              {t(v.validated ? 'milestones.plan.versionBy' : 'milestones.plan.publishedBy', {
                who: v.by,
                date: formatDay(v.at),
              })}
              {v.author !== v.by && ` ${t('milestones.plan.versionAuthor', { who: v.author })}`}
              {v.note && <small>{v.note}</small>}
            </span>
            {!v.validated && <Badge>{t('milestones.plan.notValidated')}</Badge>}
          </li>
        ))}
      </ol>
    </S.Box>
  );
}
