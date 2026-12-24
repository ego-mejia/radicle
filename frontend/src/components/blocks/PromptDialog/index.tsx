import { Copy } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useErrorMessage } from '../../../hooks/useErrorMessage';
import { useToast } from '../../../hooks/useToast';
import { Button } from '../../ui/Button';
import { FormError } from '../../ui/Field';
import { Modal } from '../../ui/Modal';
import * as S from './style';

type Props = {
  title: string;
  help: string;
  /** What to paste, once it is known. */
  prompt?: string;
  error?: unknown;
  copied: string;
  onClose: () => void;
  /** What it needs first, above the text. */
  children?: ReactNode;
};

/** A prompt to read and copy for your own Claude, Codex or agent. Radicle runs nothing
 * (ADR 0052). */
export function PromptDialog({ title, help, prompt, error, copied, onClose, children }: Props) {
  const { t } = useTranslation();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(prompt!);
      toast(copied);
      onClose();
    } catch {
      toast(t('blocks.ask.notCopied'), 'error');
    }
  };
  return (
    <Modal
      open
      onOpenChange={(open) => !open && onClose()}
      title={title}
      width={640}
      footer={
        <>
          <Button onClick={onClose}>{t('common.close')}</Button>
          <Button variant="primary" disabled={!prompt} onClick={() => void copy()}>
            <Copy aria-hidden />
            {t('common.copy')}
          </Button>
        </>
      }
    >
      <S.Box>
        <p>{help}</p>
        {children}
        {prompt && (
          <pre tabIndex={0} aria-label={t('blocks.ask.text')}>
            {prompt}
          </pre>
        )}
        <FormError>{Boolean(error) && errorMessage(error)}</FormError>
      </S.Box>
    </Modal>
  );
}
