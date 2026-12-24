import { Copy, MessageSquareText } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from '../../../hooks/useToast';
import { Button } from '../../ui/Button';
import * as S from './style';

type Props = {
  label: string;
  hint: string;
  /** What to paste in the Claude you connected, from what the person wrote. */
  prompt: (text: string) => string;
  /** Instead of Copy prompt. */
  copy?: string;
  /** Instead of Copied. Paste it in your Claude. */
  copied?: string;
  /** Over a canvas, at the bottom. */
  floating?: boolean;
  'data-tour'?: string;
};

/** Turns what you want into a prompt for your own Claude, which does it over MCP. Radicle calls
 * no model (ADR 0052). */
export function AskBox({ label, hint, prompt, copy, copied, floating = false, ...rest }: Props) {
  const { t } = useTranslation();
  const toast = useToast();
  const [text, setText] = useState('');
  const button = copy ?? t('blocks.ask.copy');
  const take = async () => {
    try {
      await navigator.clipboard.writeText(prompt(text.trim()));
      toast(copied ?? t('blocks.ask.copied'));
      setText('');
    } catch {
      toast(t('blocks.ask.notCopied'), 'error');
    }
  };
  return (
    <S.Box
      {...rest}
      $floating={floating}
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim()) void take();
      }}
    >
      <MessageSquareText aria-hidden />
      <input
        aria-label={label}
        placeholder={hint}
        value={text}
        maxLength={2000}
        onChange={(e) => setText(e.target.value)}
      />
      <Button type="submit" size="sm" disabled={!text.trim()} aria-label={button}>
        <Copy aria-hidden />
        <S.Wide>{button}</S.Wide>
      </Button>
    </S.Box>
  );
}
