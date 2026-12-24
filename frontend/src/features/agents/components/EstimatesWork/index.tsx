import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '../../../../components/ui/EmptyState';
import { Field } from '../../../../components/ui/Field';
import { Select } from '../../../../components/ui/Input';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import { fetchReport, reportKeys, type ReportParams } from '../../../../services/api/reports';
import { EstimateReport } from '../../../reports/components/EstimateReport';
import * as S from './style';

const GROUPS = ['area', 'type', 'tag', 'milestone'] as const;

/** What Rayo does, in one project: what was estimated against what it took (RAD-190). */
export function EstimatesWork({ project, picker }: { project: string; picker: React.ReactNode }) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const [by, setBy] = useState<(typeof GROUPS)[number]>('area');
  const params: ReportParams = { project, by };
  const { data, error } = useQuery({
    queryKey: reportKeys.data('estimates', params),
    queryFn: () => fetchReport('estimates', params),
  });
  return (
    <>
      <S.Bar>
        {picker}
        <Field label={t('reports.groupBy')}>
          <Select value={by} onChange={(e) => setBy(e.target.value as typeof by)}>
            {GROUPS.map((g) => (
              <option key={g} value={g}>
                {t(`reports.fields.${g}`)}
              </option>
            ))}
          </Select>
        </Field>
      </S.Bar>
      {error ? (
        <p role="alert">{errorMessage(error)}</p>
      ) : !data ? (
        <PageSpinner />
      ) : (data.summary as { measured: number }).measured === 0 ? (
        <EmptyState plant="pot" title={t('reports.estimates.none')} />
      ) : (
        <EstimateReport report={data} />
      )}
    </>
  );
}
