import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '../../../../components/ui/EmptyState';
import { Field } from '../../../../components/ui/Field';
import { Select } from '../../../../components/ui/Input';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import { useMe } from '../../../../hooks/useMe';
import { fetchReport, reportKeys, type ReportParams } from '../../../../services/api/reports';
import { EstimateReport } from '../../../reports/components/EstimateReport';
import * as S from './style';

const GROUPS = ['area', 'type', 'tag', 'milestone'] as const;

/** What Rayo does, with your own closed tickets: estimated against real, project by project. */
export function WorkTab() {
  const { t } = useTranslation();
  const me = useMe();
  const errorMessage = useErrorMessage();
  const projects = me.projects ?? [];
  const [picked, setPicked] = useState<string | null>(null);
  const [by, setBy] = useState<(typeof GROUPS)[number]>('area');
  const project = picked ?? projects[0]?.key;
  const params: ReportParams = { project, by };
  const { data, error } = useQuery({
    queryKey: reportKeys.data('estimates', params),
    queryFn: () => fetchReport('estimates', params),
    enabled: Boolean(project),
  });

  if (!project) return <EmptyState plant="seed" title={t('agents.work.noProjects')} />;
  return (
    <S.Work>
      <S.Bar>
        <Field label={t('create.project')}>
          <Select value={project} onChange={(e) => setPicked(e.target.value)}>
            {projects.map((p) => (
              <option key={p.key} value={p.key}>
                {p.key} · {p.name}
              </option>
            ))}
          </Select>
        </Field>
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
    </S.Work>
  );
}
