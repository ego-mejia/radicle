import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from '../../../../components/ui/ConfirmDialog';
import { SettingsCard } from '../../../../components/ui/SettingsCard';
import { Switch } from '../../../../components/ui/Switch';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import { useMe } from '../../../../hooks/useMe';
import { useToast } from '../../../../hooks/useToast';
import { adminKeys, fetchLocalNetwork, setLocalNetwork } from '../../../../services/api/admin';
import * as S from './style';

/** The Mac app's door to its network (ADR 0071): closed until its owner reads what it means. */
export function LocalNetworkSwitch() {
  const { t } = useTranslation();
  const me = useMe();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [asking, setAsking] = useState(false);
  const { data } = useQuery({ queryKey: adminKeys.network, queryFn: fetchLocalNetwork });
  const change = useMutation({
    mutationFn: setLocalNetwork,
    onSuccess: (now) => queryClient.setQueryData(adminKeys.network, now),
    onError: (error) => toast(errorMessage(error), 'error'),
  });
  if (!data) return null;
  return (
    <S.Door>
      <Switch
        checked={data.enabled}
        disabled={!me.desktop || change.isPending}
        onChange={(on) => (on ? setAsking(true) : change.mutate(false))}
      >
        <b>{t('admin.network.title')}</b>
        <small>{t(me.desktop ? 'admin.network.off' : 'admin.network.onlyThere')}</small>
      </Switch>
      {data.enabled && (
        <S.Note role="note">
          <TriangleAlert aria-hidden />
          <span>
            {data.url ? (
              <>
                {t('admin.network.open')} <code>{data.url}</code>.
              </>
            ) : (
              t('admin.network.noNetwork')
            )}{' '}
            {t('admin.network.close')}
          </span>
        </S.Note>
      )}
      <ConfirmDialog
        open={asking}
        danger={false}
        title={t('admin.network.ask')}
        message={t('admin.network.warning')}
        confirmLabel={t('admin.network.turnOn')}
        onCancel={() => setAsking(false)}
        onConfirm={() => {
          setAsking(false);
          change.mutate(true);
        }}
      />
    </S.Door>
  );
}

/** Only in the Mac app: a server is already reachable at its own address. */
export function LocalNetworkCard() {
  const { t } = useTranslation();
  const { data } = useQuery({ queryKey: adminKeys.network, queryFn: fetchLocalNetwork });
  if (!data) return null;
  return (
    <SettingsCard title={t('admin.network.card')}>
      <LocalNetworkSwitch />
    </SettingsCard>
  );
}
