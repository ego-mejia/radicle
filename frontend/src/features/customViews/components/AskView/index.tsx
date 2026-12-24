import { Copy, MessageSquareText } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../components/ui/Button';
import { useToast } from '../../../../hooks/useToast';
import { Box, Wide } from '../../../flows/components/AskClaude/style';

type Props = {
  /** The saved view to change; without it, the prompt asks for a new one. */
  view?: { id: string; title: string };
};

/** Turns what you want to see into a prompt for your own Claude, which puts the view together
 * over MCP and shows it in the chat. Radicle calls no model (ADR 0052). */
export function AskView({ view }: Props) {
  const { t } = useTranslation();
  const toast = useToast();
  const [text, setText] = useState('');
  const copy = async () => {
    const prompt = t(view ? 'customViews.ask.change' : 'customViews.ask.create', {
      title: view?.title,
      id: view?.id,
      text: text.trim(),
      interpolation: { escapeValue: false },
    });
    try {
      await navigator.clipboard.writeText(prompt);
      toast(t('customViews.ask.copied'));
      setText('');
    } catch {
      toast(t('customViews.ask.notCopied'), 'error');
    }
  };
  return (
    <Box
      $floating={false}
      data-tour="views.ask"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim()) void copy();
      }}
    >
      <MessageSquareText aria-hidden />
      <input
        aria-label={t(view ? 'customViews.ask.label' : 'customViews.ask.labelNew')}
        placeholder={t(view ? 'customViews.ask.hint' : 'customViews.ask.hintNew')}
        value={text}
        maxLength={2000}
        onChange={(e) => setText(e.target.value)}
      />
      <Button
        type="submit"
        size="sm"
        disabled={!text.trim()}
        aria-label={t('customViews.ask.copy')}
      >
        <Copy aria-hidden />
        <Wide>{t('customViews.ask.copy')}</Wide>
      </Button>
    </Box>
  );
}
