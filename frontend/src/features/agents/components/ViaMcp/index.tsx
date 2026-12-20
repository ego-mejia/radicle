import { Plug } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import * as S from './style';

/** The MCP tools that do what the screen above does, so the user's Claude can do it too. */
export function ViaMcp({ tools }: { tools: string[] }) {
  const { t } = useTranslation();
  return (
    <S.Line>
      <Plug aria-hidden size={14} />
      {t('agents.viaMcp')}
      {tools.map((tool) => (
        <code key={tool}>{tool}</code>
      ))}
    </S.Line>
  );
}
