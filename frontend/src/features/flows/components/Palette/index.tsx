import { GitFork, ListPlus, Repeat2, UserCheck, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BLOCKS, type Block } from '../../lib/blocks';
import * as S from './style';

export const BLOCK_TYPE = 'application/x-radicle-block';

const ICONS = {
  step: ListPlus,
  review: Users,
  approval: UserCheck,
  condition: GitFork,
  repeat: Repeat2,
} as const;

/** The blocks to build with: a click adds one after the chosen step, a drag leaves it where
 * you let go. */
export function Palette({ onAdd }: { onAdd: (block: Block) => void }) {
  const { t } = useTranslation();
  return (
    <S.Bar role="toolbar" aria-label={t('flows.palette.title')}>
      {BLOCKS.map((block) => {
        const Icon = ICONS[block];
        return (
          <S.Item
            key={block}
            type="button"
            draggable
            title={t(`flows.palette.${block}Help`)}
            onClick={() => onAdd(block)}
            onDragStart={(e) => {
              e.dataTransfer.setData(BLOCK_TYPE, block);
              e.dataTransfer.effectAllowed = 'copy';
            }}
          >
            <Icon aria-hidden />
            {t(`flows.palette.${block}`)}
          </S.Item>
        );
      })}
    </S.Bar>
  );
}
