import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Badge } from '../../../../../../components/ui/Badge';
import { relativeTime } from '../../../../../../lib/format';
import type { WrittenReport, WrittenReports } from '../../../../../../services/api/folioReports';
import * as S from './style';

const SHOWN = 6;

function Row({ report }: { report: WrittenReport }) {
  const { t } = useTranslation();
  const about = [report.ticket, report.space, relativeTime(report.updated_at)];
  const inside = (
    <>
      <b>{report.title}</b>
      <p>{report.about}</p>
      <small>{about.filter(Boolean).join(' · ')}</small>
    </>
  );
  return (
    <li>
      {report.submission_id ? (
        <Link to="/approvals">
          <Badge tone="warning">{t('agents.reports.waits')}</Badge>
          {inside}
        </Link>
      ) : (
        <Link to="/folio/p/$page" params={{ page: report.node.id }}>
          {inside}
        </Link>
      )}
    </li>
  );
}

/** The reports of a project: the ones that wait for you first, then the newest. */
export function ReportList({ reports, project }: { reports: WrittenReports; project: string }) {
  const { t } = useTranslation();
  const all = [...reports.waiting, ...reports.items];
  if (all.length === 0) return <p>{t('agents.reports.none', { project })}</p>;
  return (
    <S.List>
      {all.slice(0, SHOWN).map((r) => (
        <Row key={r.submission_id ?? r.node.id} report={r} />
      ))}
    </S.List>
  );
}
