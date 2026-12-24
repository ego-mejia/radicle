import { Copy, MessageSquareText } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../components/ui/Button';
import { useToast } from '../../../../hooks/useToast';
import type { Flow } from '../../../../services/api/flows';
import * as S from './style';

type Props = {
  /** The flow to change; without it, the prompt asks for a new one. */
  flow?: Pick<Flow, 'slug' | 'name'>;
  project?: string;
};

/** Writing to the flow (mockup S): Radicle turns what you ask into a prompt for your own
 * Claude, which draws it over MCP. Radicle calls no model (ADR 0052). */
export function AskClaude({ flow, project }: Props) {
  const { t } = useTranslation();
  const toast = useToast();
  const [text, setText] = useState('');
  const copy = async () => {
    const where = project ? t('flows.ask.inProject', { project }) : t('flows.ask.asTemplate');
    const prompt = t(flow ? 'flows.ask.change' : 'flows.ask.create', {
      name: flow?.name,
      slug: flow?.slug,
      where,
      text: text.trim(),
      interpolation: { escapeValue: false },
    });
    try {
      await navigator.clipboard.writeText(prompt);
      toast(t(flow ? 'flows.ask.copied' : 'flows.ask.copiedNew'));
      setText('');
    } catch {
      toast(t('flows.ask.notCopied'), 'error');
    }
  };
  return (
    <S.Box
      $floating={Boolean(flow)}
      data-tour="flows.ask"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim()) void copy();
      }}
    >
      <MessageSquareText aria-hidden />
      <input
        aria-label={t(flow ? 'flows.ask.label' : 'flows.ask.labelNew')}
        placeholder={t(flow ? 'flows.ask.hint' : 'flows.ask.hintNew')}
        value={text}
        maxLength={2000}
        onChange={(e) => setText(e.target.value)}
      />
      <Button type="submit" size="sm" disabled={!text.trim()} aria-label={t('flows.ask.copy')}>
        <Copy aria-hidden />
        <S.Wide>{t('flows.ask.copy')}</S.Wide>
      </Button>
    </S.Box>
  );
}
