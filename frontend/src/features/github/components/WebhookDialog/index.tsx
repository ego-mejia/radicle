import { Copy, ExternalLink } from 'lucide-react';
import { Trans, useTranslation } from 'react-i18next';
import { AnchorButton, Button } from '../../../../components/ui/Button';
import { Field } from '../../../../components/ui/Field';
import { Input } from '../../../../components/ui/Input';
import { Modal } from '../../../../components/ui/Modal';
import { useToast } from '../../../../hooks/useToast';
import type { GitHubWebhook } from '../../../../services/api/github';
import * as S from './style';

type Props = { host: string; fullName: string; webhook: GitHubWebhook; onClose: () => void };

/** What to paste in the repo's webhooks on GitHub. The secret shows only here. */
export function WebhookDialog({ host, fullName, webhook, onClose }: Props) {
  const { t } = useTranslation();
  const toast = useToast();
  const copy = (text: string) =>
    void navigator.clipboard.writeText(text).then(() => toast(t('common.copied')));
  return (
    <Modal
      open
      onOpenChange={(open) => !open && onClose()}
      title={t('github.webhookTitle')}
      footer={
        <Button variant="primary" onClick={onClose}>
          {t('github.webhookDone')}
        </Button>
      }
    >
      <S.Help>
        <Trans i18nKey="github.webhookHelp">
          <b />
          <b />
          <b />
          <b />
        </Trans>
      </S.Help>
      <div>
        <AnchorButton
          href={`https://${host}/${fullName}/settings/hooks/new`}
          target="_blank"
          rel="noreferrer"
        >
          <ExternalLink aria-hidden />
          {t('github.webhookOpen')}
        </AnchorButton>
      </div>
      {(['url', 'secret'] as const).map((name) => (
        <S.Copy key={name}>
          <Field label={t(`github.webhook.${name}`)}>
            <Input readOnly value={webhook[name]} onFocus={(e) => e.target.select()} />
          </Field>
          <Button
            aria-label={`${t('common.copy')} ${t(`github.webhook.${name}`)}`}
            onClick={() => copy(webhook[name])}
          >
            <Copy aria-hidden />
            {t('common.copy')}
          </Button>
        </S.Copy>
      ))}
      <S.Once>{t('github.webhookOnce')}</S.Once>
    </Modal>
  );
}
