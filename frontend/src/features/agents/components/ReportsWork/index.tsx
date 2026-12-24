import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { PenLine } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../components/ui/Button';
import { Field } from '../../../../components/ui/Field';
import { Select } from '../../../../components/ui/Input';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import { localDay } from '../../../../lib/format';
import { toDay, toIso } from '../../../../lib/timeline';
import {
  fetchReportNumbers,
  fetchWrittenReports,
  writtenReportKeys,
} from '../../../../services/api/folioReports';
import { ReportDialog } from '../../../folio/components/ReportDialog';
import { ReportStyle } from '../ReportStyle';
import { Bar } from '../RulesWork/style';
import { NumberTiles } from './components/NumberTiles';
import { ReportList } from './components/ReportList';
import * as S from './style';

const DAYS = [7, 14, 30];

/** What Pixel does, in one project: the numbers a report can use, the reports there are and
 * what was closed and nobody wrote about (RAD-192). */
export function ReportsWork({ project, picker }: { project: string; picker: React.ReactNode }) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const [days, setDays] = useState(7);
  const [asking, setAsking] = useState<{ ticket?: string } | null>(null);
  const end = localDay();
  const start = toIso(toDay(end) - days + 1);
  const numbers = useQuery({
    queryKey: writtenReportKeys.numbers(project, days),
    queryFn: () => fetchReportNumbers(project, start, end),
  });
  const written = useQuery({
    queryKey: writtenReportKeys.project(project),
    queryFn: () => fetchWrittenReports({ project }),
  });
  const error = numbers.error ?? written.error;
  const closed = numbers.data?.items.find((n) => n.id === 'closed')?.value;

  return (
    <>
      <Bar>
        {picker}
        <Field label={t('agents.reports.days')}>
          <Select value={days} onChange={(e) => setDays(Number(e.target.value))}>
            {DAYS.map((n) => (
              <option key={n} value={n}>
                {t('agents.reports.last', { count: n })}
              </option>
            ))}
          </Select>
        </Field>
        <S.Write>
          <Button variant="primary" onClick={() => setAsking({})}>
            <PenLine aria-hidden />
            {t('folio.reports.write')}
          </Button>
        </S.Write>
      </Bar>
      {error ? (
        <p role="alert">{errorMessage(error)}</p>
      ) : !numbers.data || !written.data ? (
        <PageSpinner />
      ) : (
        <S.Cards>
          <S.Column>
            <S.Card>
              <h3>{t('agents.reports.numbers')}</h3>
              <p>{t('agents.reports.numbersHint')}</p>
              <NumberTiles project={project} numbers={numbers.data.items} />
            </S.Card>
            <S.Card>
              <h3>{t('agents.reports.written')}</h3>
              <ReportList reports={written.data} project={project} />
            </S.Card>
          </S.Column>
          <S.Column>
            <S.Card>
              <h3>{t('agents.reports.unwritten')}</h3>
              {written.data.unwritten.length === 0 ? (
                <p>{t('agents.reports.allWritten')}</p>
              ) : (
                <S.Tickets>
                  {written.data.unwritten.map((one) => (
                    <li key={one.key}>
                      <Link to="/t/$key" params={{ key: one.key }}>
                        <span>{one.key}</span> {one.title}
                      </Link>
                      <Button size="sm" onClick={() => setAsking({ ticket: one.key })}>
                        {t('folio.reports.document')}
                      </Button>
                    </li>
                  ))}
                </S.Tickets>
              )}
            </S.Card>
            <S.Card>
              <h3>{t('agents.reports.how')}</h3>
              <ReportStyle />
            </S.Card>
          </S.Column>
        </S.Cards>
      )}
      {asking && (
        <ReportDialog
          of={asking.ticket ? { ticket: asking.ticket } : { project, start, end }}
          about={
            closed === undefined
              ? undefined
              : { value: closed, label: t('folio.reports.project.about', { count: closed }) }
          }
          estimate={asking.ticket ? written.data?.ticket_estimate : written.data?.project_estimate}
          error={error}
          onClose={() => setAsking(null)}
        />
      )}
    </>
  );
}
