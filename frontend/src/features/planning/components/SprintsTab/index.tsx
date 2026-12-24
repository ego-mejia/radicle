import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Badge } from '../../../../components/ui/Badge';
import { EmptyState } from '../../../../components/ui/EmptyState';
import { formatDate } from '../../../../lib/format';
import type { PlanningSprint } from '../../../../services/api/types';
import type { Tones } from '../../lib/projects';
import * as S from './style';

type Props = { sprints: PlanningSprint[]; tones: Tones };

/** Active and upcoming sprints of the chosen projects, each with its project and board. */
export function SprintsTab({ sprints, tones }: Props) {
  const { t } = useTranslation();
  if (sprints.length === 0)
    return (
      <EmptyState
        plant="sprout"
        title={t('planning.noSprints')}
        text={t('planning.noSprintsText')}
      />
    );
  const dates = (s: PlanningSprint) =>
    s.start_date || s.end_date
      ? t('planning.span', { start: formatDate(s.start_date), end: formatDate(s.end_date) })
      : t('planning.noDate');
  return (
    <S.Table>
      <thead>
        <tr>
          <th>{t('planning.project')}</th>
          <th>{t('planning.sprint')}</th>
          <th>{t('planning.dates')}</th>
          <th>{t('planning.progress')}</th>
          <th>{t('planning.remaining')}</th>
        </tr>
      </thead>
      <tbody>
        {sprints.map((s) => (
          <tr key={s.id}>
            <td>
              <S.Project>
                <S.Dot $tone={tones.get(s.project_key)} aria-hidden />
                {s.project_key}
              </S.Project>
            </td>
            <td>
              <Link
                to="/p/$key/backlog"
                params={{ key: s.project_key }}
                search={{ board: s.board_id }}
              >
                {s.name}
              </Link>
              <Badge tone={s.state === 'active' ? 'accent' : 'neutral'}>
                {t(`planning.state.${s.state === 'active' ? 'active' : 'future'}`)}
              </Badge>
              <S.Board>{s.board_name}</S.Board>
            </td>
            <td>{dates(s)}</td>
            <td>{t('planning.doneOf', { done: s.done_count, total: s.ticket_count })}</td>
            <td>{t('sprints.hours', { hours: s.remaining_hours })}</td>
          </tr>
        ))}
      </tbody>
    </S.Table>
  );
}
