import { useQuery } from '@tanstack/react-query';
import { PenLine } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../components/ui/Button';
import { localDay } from '../../../../lib/format';
import { toDay, toIso } from '../../../../lib/timeline';
import { fetchFolioMe, folioKeys } from '../../../../services/api/folio';
import {
  fetchReportNumbers,
  fetchWrittenReports,
  writtenReportKeys,
} from '../../../../services/api/folioReports';
import { ReportDialog } from '../../../folio/components/ReportDialog';

const DAYS = 7;

function Ask({ project, onClose }: { project: string; onClose: () => void }) {
  const { t } = useTranslation();
  const end = localDay();
  const start = toIso(toDay(end) - DAYS + 1);
  const numbers = useQuery({
    queryKey: writtenReportKeys.numbers(project, DAYS),
    queryFn: () => fetchReportNumbers(project, start, end),
  });
  const written = useQuery({
    queryKey: writtenReportKeys.project(project),
    queryFn: () => fetchWrittenReports({ project }),
  });
  const closed = numbers.data?.items.find((n) => n.id === 'closed')?.value;
  return (
    <ReportDialog
      of={{ project, start, end }}
      about={
        closed === undefined
          ? undefined
          : { value: closed, label: t('folio.reports.project.about', { count: closed }) }
      }
      estimate={written.data?.project_estimate}
      error={numbers.error ?? written.error}
      onClose={onClose}
    />
  );
}

/** Next to the charts of a project: ask Pixel to write how it is going (RAD-192). Hidden
 * without access to Docs, which is where the page goes. */
export function WriteReport({ project }: { project: string }) {
  const { t } = useTranslation();
  const [asking, setAsking] = useState(false);
  const { data: folio } = useQuery({
    queryKey: folioKeys.me,
    queryFn: fetchFolioMe,
    staleTime: 60_000,
    retry: false,
  });
  if (!folio) return null;
  return (
    <>
      <Button onClick={() => setAsking(true)}>
        <PenLine aria-hidden />
        {t('folio.reports.write')}
      </Button>
      {asking && <Ask project={project} onClose={() => setAsking(false)} />}
    </>
  );
}
