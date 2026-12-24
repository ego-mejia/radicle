import { Copy, Link2Off } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../../../components/ui/Button';
import { Input } from '../../../../../../components/ui/Input';
import { useToast } from '../../../../../../hooks/useToast';
import type { PlanView } from '../../../../../../services/api/planningViews';
import { Row, Text } from '../../style';
import * as S from './style';

/** The address of a Radicle that only answers on its own computer, like the Mac app's. */
const isLocal = (url: string) => /^https?:\/\/(localhost|127\.0\.0\.1)[:/]/.test(url);

type Props = { link: PlanView['public_link']; busy: boolean; onChange: (on: boolean) => void };

/** A read-only link that opens without an account until it is revoked. */
export function PublicLink({ link, busy, onChange }: Props) {
  const { t } = useTranslation();
  const toast = useToast();
  return (
    <section>
      <S.Switch>
        <input
          type="checkbox"
          role="switch"
          checked={Boolean(link)}
          disabled={busy}
          onChange={(e) => onChange(e.target.checked)}
        />
        <span>
          <b>{t('planning.share.link')}</b>
          <Text as="span">{t('planning.share.linkHelp')}</Text>
        </span>
      </S.Switch>
      {link && (
        <S.Open>
          <Row>
            <S.Url>
              <Input
                readOnly
                aria-label={t('planning.share.link')}
                value={link.url}
                onFocus={(e) => e.target.select()}
              />
            </S.Url>
            <Button
              onClick={() =>
                void navigator.clipboard
                  .writeText(link.url)
                  .then(() => toast(t('planning.share.copied')))
              }
            >
              <Copy aria-hidden />
              {t('planning.share.copy')}
            </Button>
            <Button variant="danger" disabled={busy} onClick={() => onChange(false)}>
              <Link2Off aria-hidden />
              {t('planning.share.revoke')}
            </Button>
          </Row>
          {isLocal(link.url) && <Text>{t('planning.share.localOnly')}</Text>}
          {link.left_out.length > 0 && (
            <Text>{t('planning.share.leftOut', { projects: link.left_out.join(', ') })}</Text>
          )}
        </S.Open>
      )}
    </section>
  );
}
