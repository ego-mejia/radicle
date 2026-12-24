import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { BlockCatalog } from '../../../../components/blocks/BlockCatalog';
import { LoadFailed } from '../../../../components/ui/LoadFailed';
import { PageTitle } from '../../../../components/ui/PageTitle';
import { Spinner } from '../../../../components/ui/Spinner';
import { fetchViewBlocks, viewBlockKeys } from '../../../../services/api/viewBlocks';
import * as S from './style';

/** Kit de bloques: the blocks Docs pages and the views in the chat are made of (RAD-177). */
export function FolioBlockKitView() {
  const { t, i18n } = useTranslation();
  const lang = i18n.resolvedLanguage ?? 'en';
  const kit = useQuery({ queryKey: viewBlockKeys.kit(lang), queryFn: () => fetchViewBlocks(lang) });
  return (
    <S.Page>
      <PageTitle title={t('blocks.kit.title')} subtitle={t('blocks.kit.subtitle')} />
      {kit.data ? (
        <BlockCatalog items={kit.data.items} groups={kit.data.groups} />
      ) : kit.isPending ? (
        <Spinner />
      ) : (
        <LoadFailed
          error={kit.error}
          notFound={t('blocks.kit.title')}
          onRetry={() => void kit.refetch()}
        />
      )}
    </S.Page>
  );
}
