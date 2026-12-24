import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Copy, Info } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../components/ui/Button';
import { Modal } from '../../../../components/ui/Modal';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import { useToast } from '../../../../hooks/useToast';
import { cleanupKeys, fetchCleanupScan } from '../../../../services/api/folioCleanups';
import * as S from './style';

type Props = {
  space: { key: string; name: string };
  onClose: () => void;
};

/** Before asking for a cleanup (RAD-195): what the space has, what it costs and the prompt.
 * Radicle never runs it: it is for the person's own Claude or Codex. */
export function CleanupDialog({ space, onClose }: Props) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const { data, error } = useQuery({
    queryKey: cleanupKeys.scan(space.key),
    queryFn: () => fetchCleanupScan(space.key),
  });
  const prompt = t('folio.cleanup.prompt', { space: space.name, key: space.key });
  const thousands = (n: number) => (n / 1000).toLocaleString(i18n.language);
  const copy = async () => {
    await navigator.clipboard.writeText(prompt);
    toast(t('folio.cleanup.copied'));
    onClose();
  };
  return (
    <Modal
      open
      onOpenChange={(open) => !open && onClose()}
      title={t('folio.cleanup.title', { space: space.name })}
      width={600}
      footer={
        <>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button variant="primary" onClick={() => void copy()} disabled={!data}>
            <Copy aria-hidden />
            {t('folio.cleanup.copy')}
          </Button>
        </>
      }
    >
      <S.Text>{t('folio.cleanup.intro')}</S.Text>
      {error ? (
        <p role="alert">{errorMessage(error)}</p>
      ) : !data ? (
        <PageSpinner />
      ) : (
        <>
          <S.Stats>
            <li>
              <b>{data.pages}</b>
              <span>{t('folio.cleanup.flagged', { count: data.flagged })}</span>
            </li>
            <li>
              <b>~{data.estimate.minutes} min</b>
              <span>{t('folio.cleanup.minutes', { max: data.estimate.minutes_max })}</span>
            </li>
            <li>
              <b>{t('folio.cleanup.tokens', { n: thousands(data.estimate.tokens) })}</b>
              <span>
                {t('folio.cleanup.tokensMax', { n: thousands(data.estimate.tokens_max) })}
              </span>
            </li>
          </S.Stats>
          <S.Prompt aria-label={t('folio.cleanup.promptLabel')}>{prompt}</S.Prompt>
          <S.Note>
            <Info aria-hidden />
            <span>
              {t('folio.cleanup.note')} <Link to="/me">{t('folio.cleanup.connect')}</Link>
            </span>
          </S.Note>
        </>
      )}
    </Modal>
  );
}
