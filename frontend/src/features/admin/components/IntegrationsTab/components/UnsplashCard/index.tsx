import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../../../../../../components/ui/Badge';
import { Button } from '../../../../../../components/ui/Button';
import { Field, FormError } from '../../../../../../components/ui/Field';
import { Input } from '../../../../../../components/ui/Input';
import { SettingsCard, SettingsParts as P } from '../../../../../../components/ui/SettingsCard';
import { useErrorMessage } from '../../../../../../hooks/useErrorMessage';
import { useToast } from '../../../../../../hooks/useToast';
import {
  coverKeys,
  fetchUnsplashSettings,
  saveUnsplashSettings,
  type UnsplashSettings,
} from '../../../../../../services/api/folioCovers';

const APPS = 'https://unsplash.com/oauth/applications';

/** The access key that turns on Unsplash photos for Docs covers (RAD-186, ADR 0060). */
export function UnsplashCard() {
  const { t } = useTranslation();
  const settings = useQuery({ queryKey: coverKeys.settings, queryFn: fetchUnsplashSettings });
  return (
    <SettingsCard title={t('integrations.unsplash.title')} help={t('integrations.unsplash.help')}>
      {settings.data && <Form settings={settings.data} />}
    </SettingsCard>
  );
}

function Form({ settings }: { settings: UnsplashSettings }) {
  const { t } = useTranslation();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const client = useQueryClient();
  const [key, setKey] = useState('');
  const [app, setApp] = useState(settings.app_name);
  const save = useMutation({
    mutationFn: saveUnsplashSettings,
    onSuccess: (saved) => {
      client.setQueryData(coverKeys.settings, saved);
      void client.invalidateQueries({ queryKey: coverKeys.options });
      setKey('');
      toast(t('integrations.unsplash.saved'));
    },
  });

  return (
    <>
      <div>
        <Badge tone={settings.enabled ? 'accent' : 'neutral'}>
          {t(settings.enabled ? 'integrations.unsplash.on' : 'integrations.unsplash.off')}
        </Badge>
      </div>
      <P.Inline
        as="form"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate({ app_name: app.trim(), ...(key.trim() && { access_key: key.trim() }) });
        }}
      >
        <Field label={t('integrations.unsplash.key')}>
          <Input
            type="password"
            autoComplete="off"
            placeholder={settings.has_key ? t('integrations.unsplash.keySaved') : ''}
            value={key}
            onChange={(e) => setKey(e.target.value)}
          />
        </Field>
        <Field label={t('integrations.unsplash.app')}>
          <Input value={app} onChange={(e) => setApp(e.target.value)} />
        </Field>
        <Button type="submit" variant="primary" disabled={save.isPending}>
          {t('common.save')}
        </Button>
        {settings.has_key && (
          <Button disabled={save.isPending} onClick={() => save.mutate({ access_key: '' })}>
            {t('integrations.unsplash.remove')}
          </Button>
        )}
      </P.Inline>
      {save.error && <FormError>{errorMessage(save.error)}</FormError>}
      <P.Muted>
        {t('integrations.unsplash.privacy')}{' '}
        <a href={APPS} target="_blank" rel="noopener noreferrer">
          {t('integrations.unsplash.getKey')}
        </a>
      </P.Muted>
    </>
  );
}
