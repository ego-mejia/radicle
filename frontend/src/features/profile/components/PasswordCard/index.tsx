import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../components/ui/Button';
import { Field } from '../../../../components/ui/Field';
import { Input } from '../../../../components/ui/Input';
import { SettingsCard } from '../../../../components/ui/SettingsCard';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import { useMe } from '../../../../hooks/useMe';
import { useToast } from '../../../../hooks/useToast';
import { authKeys, updateMe } from '../../../../services/api/auth';
import * as S from './style';

/** The password is optional (ADR 0051): someone without one sets it without a current one,
 * and the Mac app never asks for the current one, so forgetting it locks nobody out. */
export function PasswordCard() {
  const { t } = useTranslation();
  const me = useMe();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const askCurrent = me.has_password && !me.desktop;
  const save = useMutation({
    mutationFn: () =>
      updateMe(
        askCurrent ? { current_password: current, new_password: next } : { new_password: next },
      ),
    onSuccess: (updated) => {
      queryClient.setQueryData(authKeys.me, updated);
      setCurrent('');
      setNext('');
      toast(t(me.has_password ? 'profile.passwordChanged' : 'profile.passwordSet'));
    },
    onError: (e: unknown) => toast(errorMessage(e), 'error'),
  });
  const help = !me.has_password
    ? t(me.email ? 'profile.passwordOptional' : 'profile.passwordOptionalNoEmail', {
        handle: me.handle,
      })
    : me.desktop
      ? t('profile.passwordForgot')
      : undefined;

  return (
    <SettingsCard
      title={t(me.has_password ? 'profile.password' : 'profile.setPassword')}
      help={help}
    >
      <S.Form
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        {askCurrent && (
          <Field label={t('profile.currentPassword')}>
            <Input
              type="password"
              autoComplete="current-password"
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
              required
            />
          </Field>
        )}
        <Field label={t('profile.newPassword')} hint={t('auth.passwordHint')}>
          <Input
            type="password"
            autoComplete="new-password"
            minLength={8}
            value={next}
            onChange={(e) => setNext(e.target.value)}
            required
          />
        </Field>
        <Button type="submit" variant="primary" disabled={save.isPending}>
          {t(me.has_password ? 'profile.changePassword' : 'profile.setPassword')}
        </Button>
      </S.Form>
    </SettingsCard>
  );
}
