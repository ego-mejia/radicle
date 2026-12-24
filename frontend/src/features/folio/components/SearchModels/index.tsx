import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LoadFailed } from '../../../../components/ui/LoadFailed';
import { SettingsCard } from '../../../../components/ui/SettingsCard';
import { PageSpinner } from '../../../../components/ui/Spinner';
import {
  fetchSearchModels,
  type SearchModels as Models,
  searchModelKeys,
} from '../../../../services/api/embeddings';
import { ModelRow } from './components/ModelRow';
import { Bar } from './components/ModelRow/style';
import { ModelTrial } from './components/ModelTrial';
import * as S from './style';

/** Still moving: a download running, or the active model re-embedding the docs. */
function busy(data?: Models): boolean {
  if (!data) return false;
  const downloading = data.models.some((m) => m.state === 'queued' || m.state === 'downloading');
  return downloading || (!!data.embedded && data.embedded.done < data.embedded.total);
}

/** Docs admin, search models (RAD-203): pick, download, try and switch the local model
 * that search by meaning runs on this machine. */
export function SearchModels() {
  const { t } = useTranslation();
  const [trying, setTrying] = useState<string | null>(null);
  const models = useQuery({
    queryKey: searchModelKeys.all,
    queryFn: fetchSearchModels,
    refetchInterval: (query) => (busy(query.state.data) ? 2000 : false),
  });
  if (models.error) {
    const retry = () => void models.refetch();
    const notFound = t('folio.searchModels.forbidden');
    return <LoadFailed error={models.error} notFound={notFound} onRetry={retry} />;
  }
  if (!models.data) return <PageSpinner />;
  const { embedded } = models.data;
  const tried = models.data.models.find((m) => m.id === trying && m.state === 'ready');
  return (
    <SettingsCard title={t('folio.searchModels.title')} help={t('folio.searchModels.help')}>
      <S.Table>
        <thead>
          <tr>
            <th>{t('folio.searchModels.columns.model')}</th>
            <th>{t('folio.searchModels.columns.size')}</th>
            <th>{t('folio.searchModels.columns.languages')}</th>
            <th>{t('folio.searchModels.columns.license')}</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {models.data.models.map((m) => (
            <ModelRow key={m.id} model={m} onTry={() => setTrying(m.id)} />
          ))}
        </tbody>
      </S.Table>
      {tried && <ModelTrial model={tried} onClose={() => setTrying(null)} />}
      {embedded && (
        <S.Progress aria-live="polite">
          <div>
            <b>
              {embedded.done < embedded.total
                ? t('folio.searchModels.reembedding')
                : t('folio.searchModels.upToDate')}
            </b>
            <small>{t('folio.searchModels.progress', embedded)}</small>
          </div>
          <Bar $percent={embedded.total ? (embedded.done / embedded.total) * 100 : 100} />
        </S.Progress>
      )}
      <S.Note>{t('folio.searchModels.switchNote')}</S.Note>
    </SettingsCard>
  );
}
