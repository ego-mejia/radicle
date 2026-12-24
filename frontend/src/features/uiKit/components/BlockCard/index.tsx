import { Copy, MessageSquareText } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BlockView } from '../../../../components/blocks/BlockView';
import { BLOCK_ICONS } from '../../../../components/blocks/icons';
import type { KitEntry } from '../../../../components/blocks/types';
import { Badge } from '../../../../components/ui/Badge';
import { Button } from '../../../../components/ui/Button';
import { useCopyText } from '../../../../hooks/useCopyText';
import * as S from './style';

type Props = { entry: KitEntry; onOpen: () => void };

/** A block of the kit drawn with the project's data, the tool that makes it and its prompt. */
export function BlockCard({ entry, onOpen }: Props) {
  const { t } = useTranslation();
  const copy = useCopyText();
  const Icon = BLOCK_ICONS[entry.id];
  const name = t(`blocks.names.${entry.id}`);
  return (
    <S.Card aria-label={name}>
      <S.Head>
        <Icon aria-hidden />
        <h3>{name}</h3>
        {entry.live === false && <Badge>{t('uiKit.example')}</Badge>}
        {entry.tool && <code>{entry.tool}</code>}
      </S.Head>
      {/* Only to look at: the whole block, with its buttons, opens as in the chat. */}
      <S.Preview {...{ inert: '' }}>
        <BlockView block={entry.example} />
      </S.Preview>
      {entry.prompt && <S.Prompt>{entry.prompt}</S.Prompt>}
      <S.Actions>
        {entry.prompt && (
          <Button size="sm" onClick={() => void copy(entry.prompt ?? '', t('uiKit.promptCopied'))}>
            <Copy aria-hidden />
            {t('uiKit.copyPrompt')}
          </Button>
        )}
        <Button size="sm" variant="ghost" onClick={onOpen}>
          <MessageSquareText aria-hidden />
          {t('uiKit.inChat')}
        </Button>
      </S.Actions>
    </S.Card>
  );
}
