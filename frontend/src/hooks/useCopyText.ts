import { useTranslation } from 'react-i18next';
import { useToast } from './useToast';

/** Copies a text and says so, or that the browser didn't let it. */
export function useCopyText(): (text: string, copied: string) => Promise<void> {
  const { t } = useTranslation();
  const toast = useToast();
  return async (text, copied) => {
    try {
      await navigator.clipboard.writeText(text);
      toast(copied);
    } catch {
      toast(t('uiKit.notCopied'), 'error');
    }
  };
}
