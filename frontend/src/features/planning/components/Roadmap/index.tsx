import { createLink } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '../../../../components/ui/EmptyState';
import { formatDate } from '../../../../lib/format';
import { dayRange, ticks, toDay } from '../../../../lib/timeline';
import type { PlanningMilestone } from '../../../../services/api/types';
import type { Tones } from '../../lib/projects';
import * as S from './style';

const BarLink = createLink(S.Bar);

type Props = { milestones: PlanningMilestone[]; tones: Tones; today: string };

/** The milestones of every chosen project on one time line: a bar from its first ticket to
 * its target (or forecast), filled by % done, colored by project, with today marked. */
export function Roadmap({ milestones, tones, today }: Props) {
  const { t, i18n } = useTranslation();
  if (milestones.length === 0)
    return (
      <EmptyState
        plant="sprout"
        title={t('planning.noMilestones')}
        text={t('planning.noMilestonesText')}
      />
    );
  const [first, last] = dayRange(
    milestones.flatMap((m) => [m.start_date, m.end_date]),
    today,
  );
  const days = last - first + 1;
  const at = (iso: string) => ((toDay(iso) - first) / days) * 100;
  const months = ticks(first, last, 'quarter', i18n.language);
  // At most about eight month names, so they never overlap; every month keeps its line.
  const step = Math.ceil(months.length / 8);
  const grid = months.map((m) => (
    <S.Line key={m.day} style={{ left: `${((m.day - first) / days) * 100}%` }} />
  ));

  return (
    <S.Chart>
      <S.Row>
        <S.Head>{t('planning.milestone')}</S.Head>
        <S.Track aria-hidden>
          {months.map((m, i) => (
            <S.Month key={m.day} style={{ left: `${((m.day - first) / days) * 100}%` }}>
              {i % step === 0 && m.label}
            </S.Month>
          ))}
        </S.Track>
      </S.Row>
      <S.Body>
        {milestones.map((m) => {
          const start = at(m.start_date);
          const end = at(m.end_date ?? m.start_date) + 100 / days;
          const tip = t('planning.barTip', {
            project: m.project_key,
            name: m.name,
            start: formatDate(m.start_date),
            end: m.end_date ? formatDate(m.end_date) : t('planning.noDate'),
            percent: Math.round(m.percent_by_count),
          });
          return (
            <S.Row key={`${m.project_key}/${m.name}`} $closed={m.status === 'closed'}>
              <S.Label>
                <S.Dot $tone={tones.get(m.project_key)} aria-hidden />
                <S.Key>{m.project_key}</S.Key>
                <span>{m.name}</span>
              </S.Label>
              <S.Track>
                {grid}
                <BarLink
                  to="/p/$key/milestones"
                  params={{ key: m.project_key }}
                  aria-label={tip}
                  title={tip}
                  $tone={tones.get(m.project_key)}
                  $undated={!m.end_date}
                  style={{ left: `${start}%`, width: `${end - start}%` }}
                >
                  <S.Fill $tone={tones.get(m.project_key)} $percent={m.percent_by_count} />
                </BarLink>
              </S.Track>
            </S.Row>
          );
        })}
        <S.Overlay aria-hidden>
          <S.Today style={{ left: `${at(today)}%` }} />
        </S.Overlay>
      </S.Body>
      <S.Help>{t('planning.roadmapHelp')}</S.Help>
    </S.Chart>
  );
}
