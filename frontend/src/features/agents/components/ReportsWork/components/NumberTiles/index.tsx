import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import type { ReportNumber } from '../../../../../../services/api/folioReports';
import * as S from './style';

/** The ones worth a look, in this order; the rest are for Pixel. */
const SHOWN = ['closed', 'created', 'open', 'blocked', 'late', 'bugs_open'];
/** What asks for attention when there is any. */
const BAD = ['blocked', 'late'];

type Props = { project: string; numbers: ReportNumber[] };

function milestones(numbers: ReportNumber[]) {
  const value = (id: string) => numbers.find((n) => n.id === id)?.value ?? 0;
  return numbers
    .filter((n) => n.id.startsWith('milestone:') && n.id.endsWith(':total'))
    .map((n) => {
      const id = n.id.slice(0, -':total'.length);
      const name = id.slice('milestone:'.length);
      return {
        name,
        total: n.value,
        done: value(`${id}:done`),
        left: value(`${id}:left`),
        percent: value(`${id}:percent`),
        query: n.query,
      };
    });
}

/** What Radicle counts and a report can say, each number with its tickets. */
export function NumberTiles({ project, numbers }: Props) {
  const { t } = useTranslation();
  const before = numbers.find((n) => n.id === 'closed_before')?.value;
  const list = (query: string | null) => ({
    to: '/p/$key/list' as const,
    params: { key: project },
    search: { q: query ?? '' },
  });
  return (
    <>
      <S.Tiles>
        {SHOWN.map((id) => {
          const n = numbers.find((one) => one.id === id);
          return n ? (
            <li key={id}>
              <Link {...list(n.query)}>
                <S.Value $bad={BAD.includes(id) && n.value > 0}>{n.value}</S.Value>
                <span>{t(`agents.reports.number.${id}`, { count: n.value })}</span>
                {id === 'closed' && before !== undefined && (
                  <small>{t('agents.reports.before', { count: before })}</small>
                )}
              </Link>
            </li>
          ) : null;
        })}
      </S.Tiles>
      {milestones(numbers).map((m) => (
        <S.Milestone key={m.name}>
          <Link {...list(m.query)}>{m.name}</Link>
          <span>{t('agents.reports.milestone', m)}</span>
          <S.Bar
            role="progressbar"
            aria-label={m.name}
            aria-valuenow={m.percent}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <i style={{ width: `${m.percent}%` }} />
          </S.Bar>
        </S.Milestone>
      ))}
    </>
  );
}
