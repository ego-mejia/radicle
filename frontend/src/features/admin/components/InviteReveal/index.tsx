import { useQuery } from '@tanstack/react-query';
import { Copy } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../components/ui/Button';
import { Modal } from '../../../../components/ui/Modal';
import { useToast } from '../../../../hooks/useToast';
import { formatDateTime } from '../../../../lib/format';
import { adminKeys, fetchLocalNetwork, type Invite } from '../../../../services/api/admin';
import { LocalNetworkSwitch } from '../LocalNetworkCard';
import * as S from './style';

type Props = {
  person: { handle: string; display_name: string };
  invite: Invite;
  onClose: () => void;
};

/** What to send someone so they can enter: the link, their user and until when it works. */
export function InviteReveal({ person, invite, onClose }: Props) {
  const { t } = useTranslation();
  const toast = useToast();
  const { data: network } = useQuery({ queryKey: adminKeys.network, queryFn: fetchLocalNetwork });
  // Opening the Mac to its network right here changes the address to send.
  const link = new URL(invite.url);
  const url = network?.enabled && network.url ? network.url + link.pathname : invite.url;
  const text = t('admin.invite.message', {
    url,
    handle: person.handle,
    until: formatDateTime(invite.expires_at),
    interpolation: { escapeValue: false },
  });
  return (
    <Modal
      open
      width={560}
      onOpenChange={(open) => !open && onClose()}
      title={t('admin.invite.title', { name: person.display_name })}
      footer={
        <>
          <Button onClick={onClose}>{t('admin.tokenDone')}</Button>
          <Button
            variant="primary"
            onClick={async () => {
              await navigator.clipboard.writeText(text);
              toast(t('admin.invite.copied'));
            }}
          >
            <Copy />
            {t('admin.invite.copy')}
          </Button>
        </>
      }
    >
      <S.Box>
        <p>{t('admin.invite.send')}</p>
        <pre>{text}</pre>
        {network && !network.enabled && <p>{t('admin.invite.closed')}</p>}
        <LocalNetworkSwitch />
      </S.Box>
    </Modal>
  );
}
