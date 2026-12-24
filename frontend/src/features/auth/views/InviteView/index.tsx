import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../components/ui/Button';
import { Field, FormError } from '../../../../components/ui/Field';
import { Input } from '../../../../components/ui/Input';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import { acceptInvite, authKeys, fetchInvite } from '../../../../services/api/auth';
import { ApiError } from '../../../../services/api/client';
import * as S from '../style';

/** The first thing someone invited sees: they make their password and enter (ADR 0071). */
export function InviteView() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const errorMessage = useErrorMessage();
  const { token } = useParams({ from: '/auth/invite/$token' });
  const [password, setPassword] = useState('');
  const invite = useQuery({
    queryKey: ['invite', token],
    queryFn: () => fetchInvite(token),
    retry: false,
  });
  const enter = useMutation({
    mutationFn: () => acceptInvite(token, password),
    onSuccess: async (me) => {
      // Someone else may have been signed in here: nothing of theirs stays.
      queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== 'invite' });
      queryClient.setQueryData(authKeys.me, me);
      await navigate({ to: '/' });
    },
  });

  if (invite.isPending) return <PageSpinner />;
  if (!invite.data) {
    const status = invite.error instanceof ApiError ? invite.error.status : 0;
    return (
      <S.Form as="div">
        <S.Heading>
          <h1>{t('auth.invite.over')}</h1>
          <p>
            {status === 410
              ? t('auth.invite.expired')
              : status === 404
                ? t('auth.invite.used')
                : errorMessage(invite.error)}
          </p>
        </S.Heading>
        <Link to="/login">{t('auth.invite.signIn')}</Link>
      </S.Form>
    );
  }
  const { handle, display_name: name } = invite.data;
  return (
    <S.Form
      onSubmit={(e) => {
        e.preventDefault();
        enter.mutate();
      }}
    >
      <S.Heading>
        <h1>{t('auth.invite.hello', { name })}</h1>
        <p>{t('auth.invite.text')}</p>
      </S.Heading>
      <FormError>{enter.error ? errorMessage(enter.error) : null}</FormError>
      <Field label={t('auth.invite.handle')} hint={t('auth.invite.handleHint')}>
        <Input value={handle} readOnly autoComplete="username" />
      </Field>
      <Field label={t('auth.password')} hint={t('auth.passwordHint')}>
        <Input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={8}
          autoFocus
          autoComplete="new-password"
        />
      </Field>
      <Button type="submit" variant="primary" block disabled={enter.isPending}>
        {enter.isPending ? t('common.saving') : t('auth.invite.enter')}
      </Button>
    </S.Form>
  );
}
