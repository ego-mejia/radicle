import { Link } from '@tanstack/react-router';
import { Copy, Info } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useErrorMessage } from '../../../hooks/useErrorMessage';
import { useToast } from '../../../hooks/useToast';
import { Button } from '../../ui/Button';
import { Facts, type Fact } from '../../ui/Facts';
import { Modal } from '../../ui/Modal';
import { PageSpinner } from '../../ui/Spinner';
import * as S from './style';

type Props = {
  title: string;
  intro: string;
  /** What to paste in the Claude or Codex you connected. */
  prompt: string;
  /** What happens when it ends. */
  note: string;
  /** How much there is to go through, and what it costs. Nothing yet: it is loading. */
  about?: Fact;
  estimate?: { minutes: number; minutes_max: number; tokens: number; tokens_max: number };
  error?: unknown;
  onClose: () => void;
};

/** Before asking an agent for something: what there is, what it costs and the prompt. Radicle
 * never runs it (ADR 0052): it is for the person's own Claude or Codex. */
export function AskAgent({ title, intro, prompt, note, about, estimate, error, onClose }: Props) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const thousands = (n: number) => (n / 1000).toLocaleString(i18n.language);
  const copy = async () => {
    await navigator.clipboard.writeText(prompt);
    toast(t('agents.ask.copied'));
    onClose();
  };
  return (
    <Modal
      open
      onOpenChange={(open) => !open && onClose()}
      title={title}
      width={600}
      footer={
        <>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button variant="primary" onClick={() => void copy()} disabled={!estimate}>
            <Copy aria-hidden />
            {t('agents.ask.copy')}
          </Button>
        </>
      }
    >
      <S.Text>{intro}</S.Text>
      {error ? (
        <p role="alert">{errorMessage(error)}</p>
      ) : !estimate || !about ? (
        <PageSpinner />
      ) : (
        <>
          <Facts
            items={[
              about,
              {
                value: `~${estimate.minutes} min`,
                label: t('agents.ask.minutes', { max: estimate.minutes_max }),
              },
              {
                value: t('agents.ask.tokens', { n: thousands(estimate.tokens) }),
                label: t('agents.ask.tokensMax', { n: thousands(estimate.tokens_max) }),
              },
            ]}
          />
          <S.Prompt aria-label={t('agents.ask.prompt')}>{prompt}</S.Prompt>
          <S.Note>
            <Info aria-hidden />
            <span>
              {note} <Link to="/me">{t('agents.ask.connect')}</Link>
            </span>
          </S.Note>
        </>
      )}
    </Modal>
  );
}
