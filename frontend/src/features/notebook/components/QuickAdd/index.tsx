import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../components/ui/Button';
import { FormError } from '../../../../components/ui/Field';
import { Input } from '../../../../components/ui/Input';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import { addNotes, notebookKeys } from '../../../../services/api/notebook';
import { shortDay } from '../../lib/groups';
import { parseQuick } from '../../lib/quick';
import * as S from './style';

/** Write an entry in one line: "mañana revisar RAD-171". Under it, how it will be saved. */
export function QuickAdd({ today }: { today: string }) {
  const { t, i18n } = useTranslation();
  const errorMessage = useErrorMessage();
  const client = useQueryClient();
  const [raw, setRaw] = useState('');
  const quick = parseQuick(raw, today);
  const add = useMutation({
    mutationFn: () => addNotes([{ ...quick, tags: [], source: null }]),
    onSuccess: () => {
      setRaw('');
      return client.invalidateQueries({ queryKey: notebookKeys.all });
    },
  });
  const tidy = raw.trim() !== '' && (quick.due_date !== null || quick.links.length > 0);

  return (
    <S.Form
      data-tour="notebook.add"
      onSubmit={(e) => {
        e.preventDefault();
        if (quick.text) add.mutate();
      }}
    >
      <S.Line>
        <Input
          aria-label={t('notebook.add.label')}
          placeholder={t('notebook.add.placeholder')}
          value={raw}
          onChange={(e) => setRaw(e.target.value)}
        />
        <Button type="submit" variant="primary" disabled={!quick.text || add.isPending}>
          {t('notebook.add.button')}
        </Button>
      </S.Line>
      {tidy && (
        <S.Preview>
          <b>{quick.text}</b>
          {quick.due_date && ` · ${shortDay(quick.due_date, i18n.resolvedLanguage ?? 'en')}`}
          {quick.links.length > 0 && ` · ${t('notebook.add.links', { count: quick.links.length })}`}
        </S.Preview>
      )}
      {add.error && <FormError>{errorMessage(add.error)}</FormError>}
    </S.Form>
  );
}
