import { Link2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../components/ui/Button';
import { Field } from '../../../../components/ui/Field';
import { Input } from '../../../../components/ui/Input';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import { useLinkedPack } from '../../hooks/useLinkedPack';
import * as S from './style';

/** Paste a link to GitHub and look at its skills before installing any (RAD-210). */
export function PackLinkForm() {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const { read } = useLinkedPack();
  const [url, setUrl] = useState('');
  return (
    <S.Form
      onSubmit={(e) => {
        e.preventDefault();
        if (url.trim()) read.mutate(url.trim());
      }}
    >
      <Field
        label={t('skills.link.label')}
        hint={t('skills.link.help')}
        error={read.error && errorMessage(read.error)}
      >
        <Input
          value={url}
          onChange={(e) => {
            setUrl(e.target.value);
            if (read.error) read.reset();
          }}
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          maxLength={500}
          placeholder="https://github.com/mattpocock/skills"
        />
      </Field>
      <Button type="submit" disabled={!url.trim() || read.isPending}>
        <Link2 aria-hidden />
        {t(read.isPending ? 'skills.link.asking' : 'skills.link.read')}
      </Button>
    </S.Form>
  );
}
