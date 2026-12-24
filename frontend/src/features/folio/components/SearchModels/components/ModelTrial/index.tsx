import { useMutation } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, IconButton } from '../../../../../../components/ui/Button';
import { FormError } from '../../../../../../components/ui/Field';
import { Input } from '../../../../../../components/ui/Input';
import { useErrorMessage } from '../../../../../../hooks/useErrorMessage';
import { type SearchModel, trySearchModel } from '../../../../../../services/api/embeddings';
import { Note } from '../../style';
import * as S from './style';

type Props = { model: SearchModel; onClose: () => void };

/** Search the docs with a downloaded model before switching to it. */
export function ModelTrial({ model, onClose }: Props) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const [q, setQ] = useState(t('folio.searchModels.trialExample'));
  const run = useMutation({ mutationFn: () => trySearchModel(model.id, q.trim()) });
  return (
    <S.Card aria-label={t('folio.searchModels.trialTitle', { name: model.name })}>
      <header>
        <b>{t('folio.searchModels.trialTitle', { name: model.name })}</b>
        <IconButton label={t('common.close')} onClick={onClose}>
          <X />
        </IconButton>
      </header>
      <S.Form
        onSubmit={(e) => {
          e.preventDefault();
          if (q.trim()) run.mutate();
        }}
      >
        <Input
          aria-label={t('folio.searchModels.trialLabel')}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <Button type="submit" disabled={!q.trim() || run.isPending}>
          {t('folio.searchModels.trialSubmit')}
        </Button>
      </S.Form>
      <FormError>{run.error ? errorMessage(run.error) : null}</FormError>
      {run.data &&
        (run.data.items.length === 0 ? (
          <Note>{t('folio.searchModels.trialNone')}</Note>
        ) : (
          <S.Hits>
            {run.data.items.map((hit) => (
              <li key={hit.node_id}>
                {hit.title}
                <S.Score title={t('folio.searchModels.similarity')}>{hit.score.toFixed(2)}</S.Score>
                <small>{hit.description}</small>
              </li>
            ))}
          </S.Hits>
        ))}
      {run.data && <Note>{t('folio.searchModels.trialTime', { ms: run.data.latency_ms })}</Note>}
    </S.Card>
  );
}
