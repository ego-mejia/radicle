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
import { ModelTable } from './components/ModelTable';
import { ModelTrial } from './components/ModelTrial';
import { OllamaCard } from './components/OllamaCard';
import { Reembedding } from './components/Reembedding';
import * as S from './style';

/** Still moving: a download running, or the active model re-embedding the docs. */
function busy(data?: Models): boolean {
  if (!data) return false;
  const downloading = data.models.some((m) => m.state === 'queued' || m.state === 'downloading');
  return downloading || (!!data.embedded && data.embedded.done < data.embedded.total);
}

/** Docs admin, search models (RAD-203): pick, download, try and switch the local model
 * that search by meaning runs on this machine, or let its Ollama run one (RAD-216). */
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
  const { embedded, active } = models.data;
  const tried = models.data.models.find((m) => m.id === trying && m.state === 'ready');
  const inUse = models.data.models.find((m) => m.id === active);
  /** The trial and the progress sit in the card of the model they are about. */
  const about = (runner: string) => (
    <>
      {tried?.runner === runner && (
        <ModelTrial key={tried.id} model={tried} onClose={() => setTrying(null)} />
      )}
      {embedded && inUse?.runner === runner && <Reembedding embedded={embedded} />}
    </>
  );
  return (
    <S.Stack>
      <SettingsCard title={t('folio.searchModels.title')} help={t('folio.searchModels.help')}>
        <ModelTable>
          {models.data.models
            .filter((m) => m.runner !== 'ollama')
            .map((m) => (
              <ModelRow key={m.id} model={m} onTry={() => setTrying(m.id)} />
            ))}
        </ModelTable>
        {about('radicle')}
        <S.Note>{t('folio.searchModels.switchNote')}</S.Note>
      </SettingsCard>
      <OllamaCard data={models.data} onTry={setTrying}>
        {about('ollama')}
      </OllamaCard>
    </S.Stack>
  );
}
