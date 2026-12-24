import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Badge } from '../../../../components/ui/Badge';
import { EmptyState } from '../../../../components/ui/EmptyState';
import { formatDate } from '../../../../lib/format';
import type { PlanningMilestone } from '../../../../services/api/types';
import type { Tones } from '../../lib/projects';
import * as S from './style';

type Props = { milestones: PlanningMilestone[]; tones: Tones };

/** Milestones of the chosen projects, each with its project, target, progress and forecast. */
export function MilestonesTab({ milestones, tones }: Props) {
  const { t } = useTranslation();
  if (milestones.length === 0)
    return (
      <EmptyState
        plant="sprout"
        title={t('planning.noMilestones')}
        text={t('planning.noMilestonesText')}
      />
    );
  return (
    <S.Table>
      <thead>
        <tr>
          <th>{t('planning.project')}</th>
          <th>{t('planning.milestone')}</th>
          <th>{t('planning.target')}</th>
          <th>{t('planning.progress')}</th>
          <th>{t('planning.forecast')}</th>
        </tr>
      </thead>
      <tbody>
        {milestones.map((m) => {
          const closed = m.status === 'closed';
          const percent = Math.round(m.percent_by_count);
          return (
            <S.Row key={`${m.project_key}/${m.name}`} $closed={closed}>
              <td>
                <S.Project>
                  <S.Dot $tone={tones.get(m.project_key)} aria-hidden />
                  {m.project_key}
                </S.Project>
              </td>
              <td>
                <Link to="/p/$key/milestones" params={{ key: m.project_key }}>
                  {m.name}
                </Link>
                {closed && <Badge>{t('milestones.closed')}</Badge>}
              </td>
              <td>{m.target_date ? formatDate(m.target_date) : t('planning.noDate')}</td>
              <td>
                <S.Progress>
                  <S.Bar
                    role="progressbar"
                    aria-valuenow={percent}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={m.name}
                  >
                    <S.Fill $percent={percent} />
                  </S.Bar>
                  {t('planning.doneOf', { done: m.done, total: m.tickets })}
                </S.Progress>
              </td>
              <S.Forecast $risk={m.state === 'at_risk'}>
                {m.forecast_date || m.state === 'done'
                  ? t(`milestones.forecast.${m.state}`, { date: formatDate(m.forecast_date) })
                  : t('milestones.forecast.no_forecast')}
              </S.Forecast>
            </S.Row>
          );
        })}
      </tbody>
    </S.Table>
  );
}
