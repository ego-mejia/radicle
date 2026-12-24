import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Download, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../../../../../../components/ui/Badge';
import { Button, IconButton } from '../../../../../../components/ui/Button';
import { ConfirmDialog } from '../../../../../../components/ui/ConfirmDialog';
import { useErrorMessage } from '../../../../../../hooks/useErrorMessage';
import { useToast } from '../../../../../../hooks/useToast';
import {
  activateSearchModel,
  deleteSearchModel,
  downloadSearchModel,
  type SearchModel,
  searchModelKeys,
} from '../../../../../../services/api/embeddings';
import * as S from './style';

/** 470 MB, 1.1 GB: what a model takes on disk. */
function size(bytes: number, locale: string): string {
  const gb = bytes >= 1e9;
  const value = new Intl.NumberFormat(locale, { maximumFractionDigits: gb ? 1 : 0 });
  return `${value.format(gb ? bytes / 1e9 : bytes / 1e6)} ${gb ? 'GB' : 'MB'}`;
}

type Props = { model: SearchModel; onTry: () => void };

/** One model of the catalog with what can be done with it now. */
export function ModelRow({ model: m, onTry }: Props) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const done = (message: string) => () => {
    void queryClient.invalidateQueries({ queryKey: searchModelKeys.all });
    toast(message);
  };
  const onError = (e: Error) => toast(errorMessage(e), 'error');
  const name = { name: m.name };
  const download = useMutation({
    mutationFn: () => downloadSearchModel(m.id),
    onSuccess: done(t('folio.searchModels.downloadStarted', name)),
    onError,
  });
  const activate = useMutation({
    mutationFn: () => activateSearchModel(m.id),
    onSuccess: done(t('folio.searchModels.used', name)),
    onError,
  });
  const remove = useMutation({
    mutationFn: () => deleteSearchModel(m.id),
    onSuccess: done(t('folio.searchModels.deleted', name)),
    onError,
  });
  const moving = m.state === 'queued' || m.state === 'downloading';
  const percent = m.size_bytes ? Math.floor((m.downloaded_bytes / m.size_bytes) * 100) : 0;
  const note = t(`folio.searchModels.notes.${m.id}`, { defaultValue: '' });

  return (
    <S.Row>
      <S.Name>
        <b>{m.repo}</b>
        {note && <small>{note}</small>}
        {moving && (
          <>
            <S.Bar $percent={percent} role="progressbar" aria-valuenow={percent} />
            <small>
              {m.state === 'queued'
                ? t('folio.searchModels.queued')
                : t('folio.searchModels.downloading', { percent })}
            </small>
          </>
        )}
        {m.state === 'failed' && m.error && <S.Error>{m.error}</S.Error>}
      </S.Name>
      <td>{size(m.size_bytes, i18n.language)}</td>
      <td>{t('folio.searchModels.languages', { count: m.languages })}</td>
      <td>
        <Badge>{m.license}</Badge>
      </td>
      <S.Actions>
        <div>
          {m.active && <Badge tone="accent">{t('folio.searchModels.inUse')}</Badge>}
          {(m.state === 'available' || m.state === 'failed') && (
            <Button size="sm" onClick={() => download.mutate()} disabled={download.isPending}>
              <Download />
              {t('folio.searchModels.download')}
            </Button>
          )}
          {m.state === 'ready' && (
            <>
              <Button size="sm" onClick={onTry}>
                {t('folio.searchModels.try')}
              </Button>
              {!m.active && (
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => activate.mutate()}
                  disabled={activate.isPending}
                >
                  {t('folio.searchModels.use')}
                </Button>
              )}
              <IconButton
                label={t('folio.searchModels.delete', name)}
                onClick={() => setConfirming(true)}
              >
                <Trash2 />
              </IconButton>
            </>
          )}
        </div>
        <ConfirmDialog
          open={confirming}
          title={t('folio.searchModels.deleteTitle', name)}
          message={t(
            m.active ? 'folio.searchModels.deleteActive' : 'folio.searchModels.deleteMessage',
          )}
          confirmLabel={t('common.delete')}
          onConfirm={() => {
            setConfirming(false);
            remove.mutate();
          }}
          onCancel={() => setConfirming(false)}
        />
      </S.Actions>
    </S.Row>
  );
}
