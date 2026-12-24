import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { Words } from '../lib/blocks';

/** The names new steps and ways out get, in the person's language. */
export function useWords(): Words {
  const { t } = useTranslation();
  return useMemo(
    () => ({
      step: t('flows.word.step'),
      review: t('flows.word.review'),
      approval: t('flows.word.approval'),
      condition: t('flows.word.condition'),
      repeat: t('flows.word.repeat'),
      yes: t('common.yes'),
      no: t('common.no'),
      ready: t('flows.word.ready'),
      again: t('flows.word.again'),
      option: t('flows.word.option'),
    }),
    [t],
  );
}
