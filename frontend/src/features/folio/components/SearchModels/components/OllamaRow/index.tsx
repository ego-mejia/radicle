import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Copy } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../../../../../../components/ui/Badge';
import { Button, IconButton } from '../../../../../../components/ui/Button';
import { useErrorMessage } from '../../../../../../hooks/useErrorMessage';
import { useToast } from '../../../../../../hooks/useToast';
import {
  activateSearchModel,
  deleteSearchModel,
  type SearchModel,
  searchModelKeys,
} from '../../../../../../services/api/embeddings';
import { modelSize } from '../../size';
import * as R from '../ModelRow/style';
import * as S from './style';

type Props = { model: SearchModel; onTry: () => void };

/** One model Ollama runs: use it, or the command that gets it. Radicle downloads nothing. */
export function OllamaRow({ model: m, onTry }: Props) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const client = useQueryClient();
  const name = { name: m.name };
  const done = (message: string) => () => {
    void client.invalidateQueries({ queryKey: searchModelKeys.all });
    toast(message);
  };
  const onError = (e: Error) => toast(errorMessage(e), 'error');
  const use = useMutation({
    mutationFn: () => activateSearchModel(m.id),
    onSuccess: done(t('folio.searchModels.used', name)),
    onError,
  });
  const stop = useMutation({
    mutationFn: () => deleteSearchModel(m.id),
    onSuccess: done(t('folio.searchModels.ollama.stopped', name)),
    onError,
  });
  const command = m.command ?? '';
  const copy = async () => {
    await navigator.clipboard.writeText(command);
    toast(t('common.copied'));
  };
  return (
    <R.Row>
      <R.Name>
        <S.Title>{m.name}</S.Title>
        <small>{t(`folio.searchModels.notes.${m.id}`)}</small>
        {m.state === 'missing' && (
          <S.Command>
            <small>{t('folio.searchModels.ollama.missing')}</small>
            <code>{command}</code>
            <IconButton label={t('folio.searchModels.ollama.copy', { command })} onClick={copy}>
              <Copy />
            </IconButton>
          </S.Command>
        )}
      </R.Name>
      <td>{modelSize(m.size_bytes, i18n.language)}</td>
      <td>{t('folio.searchModels.languages', { count: m.languages })}</td>
      <td>
        <Badge>{m.license}</Badge>
      </td>
      <R.Actions>
        <div>
          {m.active && <Badge tone="accent">{t('folio.searchModels.inUse')}</Badge>}
          {m.state === 'ready' && (
            <Button size="sm" onClick={onTry}>
              {t('folio.searchModels.try')}
            </Button>
          )}
          {m.active ? (
            <Button size="sm" onClick={() => stop.mutate()} disabled={stop.isPending}>
              {t('folio.searchModels.ollama.stop')}
            </Button>
          ) : (
            m.state === 'ready' && (
              <Button
                size="sm"
                variant="primary"
                onClick={() => use.mutate()}
                disabled={use.isPending}
              >
                {t('folio.searchModels.use')}
              </Button>
            )
          )}
        </div>
      </R.Actions>
    </R.Row>
  );
}
