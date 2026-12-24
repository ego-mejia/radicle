import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BlockData } from '../../../../components/blocks/BlockCatalog/components/BlockData';
import { BlockView } from '../../../../components/blocks/BlockView';
import type { KitEntry } from '../../../../components/blocks/types';
import { Button } from '../../../../components/ui/Button';
import { Modal } from '../../../../components/ui/Modal';
import { Tabs } from '../../../../components/ui/Tabs';
import { useCopyText } from '../../../../hooks/useCopyText';
import * as S from './style';

type Props = { entry: KitEntry; onClose: () => void };

/** A block as it comes out in the chat after its prompt, and the data the agent sends. */
export function ChatPreview({ entry, onClose }: Props) {
  const { t } = useTranslation();
  const copy = useCopyText();
  const [tab, setTab] = useState<'chat' | 'data'>('chat');
  const prompt = entry.prompt;
  return (
    <Modal
      open
      width={760}
      onOpenChange={(open) => !open && onClose()}
      title={t(`blocks.names.${entry.id}`)}
      footer={
        prompt && (
          <Button variant="primary" onClick={() => void copy(prompt, t('uiKit.promptCopied'))}>
            <Copy aria-hidden />
            {t('uiKit.copyPrompt')}
          </Button>
        )
      }
    >
      <S.About>{t(`blocks.about.${entry.id}`)}</S.About>
      <Tabs
        label={t('uiKit.how')}
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'chat', label: t('uiKit.tabs.chat') },
          { id: 'data', label: t('uiKit.tabs.data') },
        ]}
      />
      {tab === 'data' ? (
        <BlockData entry={entry} />
      ) : (
        <S.Chat>
          {prompt && <S.Said>{prompt}</S.Said>}
          {entry.tool && (
            <S.Tool>
              <Check aria-hidden /> radicle · {entry.tool}
            </S.Tool>
          )}
          <S.Drawn>
            <BlockView block={entry.example} />
          </S.Drawn>
          {entry.live === false && <S.About>{t('uiKit.exampleNote')}</S.About>}
        </S.Chat>
      )}
    </Modal>
  );
}
