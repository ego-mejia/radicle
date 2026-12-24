import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { formatMinutes } from '../../../../lib/duration';
import type { ReportData } from '../../../../services/api/types';
import { type Card, SummaryCards } from '../ReportChart/components/SummaryCards';
import * as S from './style';

type Row = {
  tickets?: number;
  expected_minutes: number;
  real_minutes: number;
  times_normal: number;
};
type Worst = {
  key: string;
  title: string;
  estimated_hours: number;
  real_minutes: number;
  times_normal: number;
};
type Summary = {
  measured: number;
  without_time: number;
  minutes_per_hour: number | null;
  worst: Worst[];
  calibration: {
    source: 'project' | 'instance' | 'starting';
    tickets: number;
    sample: { hours: number; likely: number; most: number }[];
  };
};

/** Fewer tickets than this say little about their group. */
const ENOUGH = 5;
const SHOWN = 12;

const times = (value: number) => `${value.toFixed(1)}x`;
const time = (minutes: number) => formatMinutes(Math.max(1, Math.round(minutes)));

/** Estimated against real (RAD-190): each group against what is normal in the project, the
 * tickets that ran over the most, and how long an estimate takes with agents. */
export function EstimateReport({ report }: { report: ReportData }) {
  const { t } = useTranslation();
  const by = report.columns[0]!;
  const s = report.summary as unknown as Summary;
  const rows = report.rows as unknown as Row[];
  const name = (row: Row) => {
    const value = String((row as unknown as Record<string, unknown>)[by]);
    return by === 'type' ? t(`ticket.types.${value}`) : value;
  };
  const groups = by === 'ticket' ? [] : rows;
  const solid = groups.filter((g) => (g.tickets ?? 0) >= ENOUGH);
  const slow = solid[0];
  const fast = solid.at(-1);
  const max = Math.max(1, ...groups.flatMap((g) => [g.expected_minutes, g.real_minutes]));
  const cards: Card[] = [
    {
      label: t('reports.estimates.measured'),
      value: s.measured,
      tone: s.measured < s.without_time ? 'warning' : undefined,
    },
    {
      label: t('reports.estimates.perHour'),
      value: s.minutes_per_hour === null ? '—' : time(s.minutes_per_hour),
    },
  ];
  if (slow && slow.times_normal > 1)
    cards.push({
      label: t('reports.estimates.slowest', { name: name(slow) }),
      value: times(slow.times_normal),
    });
  if (fast && fast.times_normal < 1)
    cards.push({
      label: t('reports.estimates.fastest', { name: name(fast) }),
      value: times(fast.times_normal),
    });

  return (
    <S.Stack>
      <SummaryCards cards={cards} />
      {s.without_time > 0 && (
        <S.Note>{t('reports.estimates.withoutTime', { count: s.without_time })}</S.Note>
      )}
      {groups.length > 0 && (
        <S.Box aria-labelledby="estimate-groups">
          <S.Head>
            <h2 id="estimate-groups">{t(`reports.estimates.by.${by}`)}</h2>
            <S.Legend>
              <span>
                <S.Swatch /> {t('reports.estimates.expected')}
              </span>
              <span>
                <S.Swatch $real /> {t('reports.estimates.real')}
              </span>
            </S.Legend>
          </S.Head>
          <S.Bars>
            {groups.slice(0, SHOWN).map((g) => {
              const few = (g.tickets ?? 0) < ENOUGH;
              return (
                <S.Row key={name(g)}>
                  <span title={name(g)}>
                    {name(g)}
                    <small>{t('reports.estimates.tickets', { count: g.tickets })}</small>
                  </span>
                  <S.Pair $few={few}>
                    <S.Bar style={{ width: `${(g.expected_minutes / max) * 100}%` }} />
                    <S.Bar $real style={{ width: `${(g.real_minutes / max) * 100}%` }} />
                  </S.Pair>
                  <span>
                    {time(g.real_minutes)}
                    <small>{t('reports.estimates.of', { time: time(g.expected_minutes) })}</small>
                  </span>
                  <b>{times(g.times_normal)}</b>
                </S.Row>
              );
            })}
          </S.Bars>
          <S.Note>
            {t('reports.estimates.how')}
            {groups.some((g) => (g.tickets ?? 0) < ENOUGH) &&
              ` ${t('reports.estimates.few', { count: ENOUGH })}`}
          </S.Note>
        </S.Box>
      )}
      <S.Two>
        {s.worst.length > 0 && (
          <S.Box aria-labelledby="estimate-worst">
            <h2 id="estimate-worst">{t('reports.estimates.worst')}</h2>
            <S.Worst>
              {s.worst.map((w) => (
                <li key={w.key}>
                  <Link to="/t/$key" params={{ key: w.key }}>
                    {w.key}
                  </Link>
                  <span title={w.title}>{w.title}</span>
                  <small>
                    {t('reports.estimates.took', {
                      hours: w.estimated_hours,
                      time: time(w.real_minutes),
                    })}
                  </small>
                  <b>{times(w.times_normal)}</b>
                </li>
              ))}
            </S.Worst>
          </S.Box>
        )}
        <S.Box aria-labelledby="estimate-minutes">
          <h2 id="estimate-minutes">{t('reports.estimates.minutes')}</h2>
          <S.Table>
            <thead>
              <tr>
                <th scope="col">{t('reports.estimates.estimate')}</th>
                <th scope="col">{t('reports.estimates.likely')}</th>
                <th scope="col">{t('reports.estimates.most')}</th>
              </tr>
            </thead>
            <tbody>
              {s.calibration.sample.map((p) => (
                <tr key={p.hours}>
                  <td>{p.hours} h</td>
                  <td>~{time(p.likely)}</td>
                  <td>{time(p.most)}</td>
                </tr>
              ))}
            </tbody>
          </S.Table>
          <S.Note>
            {t(`reports.estimates.source.${s.calibration.source}`, {
              count: s.calibration.tickets,
            })}
          </S.Note>
        </S.Box>
      </S.Two>
    </S.Stack>
  );
}
