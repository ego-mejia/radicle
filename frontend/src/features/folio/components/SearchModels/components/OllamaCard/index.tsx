import { useMutation, useQueryClient } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../../../components/ui/Button';
import { Field, FormError } from '../../../../../../components/ui/Field';
import { Input } from '../../../../../../components/ui/Input';
import { SettingsCard } from '../../../../../../components/ui/SettingsCard';
import { useErrorMessage } from '../../../../../../hooks/useErrorMessage';
import { ApiError } from '../../../../../../services/api/client';
import {
  type SearchModels,
  searchModelKeys,
  setOllama,
} from '../../../../../../services/api/embeddings';
import { ModelTable } from '../ModelTable';
import { OllamaRow } from '../OllamaRow';
import * as S from './style';

type Props = { data: SearchModels; onTry: (id: string) => void; children?: React.ReactNode };

/** The models this computer's Ollama runs (RAD-216): off until an admin turns it on. */
export function OllamaCard({ data, onTry, children }: Props) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const client = useQueryClient();
  const { ollama } = data;
  const [url, setUrl] = useState(ollama.url);
  const save = useMutation({
    mutationFn: setOllama,
    onSuccess: (saved) => {
      client.setQueryData(searchModelKeys.all, saved);
      setUrl(saved.ollama.url);
    },
  });
  /** The address was refused: said beside it, in the person's language. */
  const refused =
    save.error instanceof ApiError && save.error.problem.errors.some((e) => e.field === 'url');
  const theirs = data.models.filter((m) => m.runner === 'ollama');
  return (
    <SettingsCard
      title={t('folio.searchModels.ollama.title')}
      help={t('folio.searchModels.ollama.help')}
    >
      <S.Check>
        <input
          type="checkbox"
          checked={ollama.enabled}
          disabled={save.isPending}
          onChange={(e) => save.mutate({ enabled: e.target.checked })}
        />
        {t('folio.searchModels.ollama.use')}
      </S.Check>
      {ollama.enabled && (
        <>
          <S.Address
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate({ enabled: true, url: url.trim() });
            }}
          >
            <Field
              label={t('folio.searchModels.ollama.address')}
              hint={t('folio.searchModels.ollama.addressHint')}
              error={refused ? t('folio.searchModels.ollama.refused') : null}
            >
              <Input value={url} onChange={(e) => setUrl(e.target.value)} spellCheck={false} />
            </Field>
            <Button type="submit" disabled={!url.trim() || save.isPending}>
              <RefreshCw aria-hidden />
              {t('folio.searchModels.ollama.check')}
            </Button>
          </S.Address>
          {!ollama.answers && (
            <S.Problem role="status">
              {t('folio.searchModels.ollama.silent', { url: ollama.url })}
            </S.Problem>
          )}
          <ModelTable>
            {theirs.map((m) => (
              <OllamaRow key={m.id} model={m} onTry={() => onTry(m.id)} />
            ))}
          </ModelTable>
          {children}
        </>
      )}
      <FormError>{save.error && !refused ? errorMessage(save.error) : null}</FormError>
    </SettingsCard>
  );
}
