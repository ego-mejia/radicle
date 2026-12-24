import { useTranslation } from 'react-i18next';
import type { SearchModels } from '../../../../../../services/api/embeddings';
import { Bar } from '../ModelRow/style';
import * as S from './style';

type Props = { embedded: NonNullable<SearchModels['embedded']> };

/** How many sections the model in use has gone through. */
export function Reembedding({ embedded }: Props) {
  const { t } = useTranslation();
  const { done, total } = embedded;
  return (
    <S.Progress aria-live="polite">
      <div>
        <b>
          {done < total ? t('folio.searchModels.reembedding') : t('folio.searchModels.upToDate')}
        </b>
        <small>{t('folio.searchModels.progress', embedded)}</small>
      </div>
      <Bar $percent={total ? (done / total) * 100 : 100} />
    </S.Progress>
  );
}
