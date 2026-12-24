import {
  ChartBarBig,
  ChartColumn,
  ChartLine,
  CircleHelp,
  FileDiff,
  Hash,
  ListChecks,
  ListOrdered,
  Milestone,
  Network,
  PanelTop,
  StickyNote,
  Table2,
  Waves,
  Workflow,
  type LucideIcon,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { BlockGroup, BlockType, KitEntry } from '../types';
import { BlockDetail } from './components/BlockDetail';
import * as S from './style';

const ICONS: Record<BlockType, LucideIcon> = {
  tiles: Hash,
  bars: ChartColumn,
  line: ChartLine,
  barlist: ChartBarBig,
  table: Table2,
  list: ListChecks,
  timeline: Milestone,
  stepper: ListOrdered,
  tree: Network,
  diff: FileDiff,
  pipeline: Workflow,
  waves: Waves,
  note: StickyNote,
  confirm: CircleHelp,
  tabs: PanelTop,
};

type Props = { items: KitEntry[]; groups: BlockGroup[] };

/** The kit's blocks by group; one opens with its fields, its example and where it is used. */
export function BlockCatalog({ items, groups }: Props) {
  const { t } = useTranslation();
  const [group, setGroup] = useState<BlockGroup | 'all'>('all');
  const [open, setOpen] = useState<BlockType | null>(null);
  const shown = items.filter((b) => group === 'all' || b.group === group);
  const selected = items.find((b) => b.id === open);

  return (
    <S.Wrap>
      <S.Chips role="group" aria-label={t('blocks.catalog.groups')}>
        {(['all', ...groups] as const).map((g) => (
          <S.Chip key={g} type="button" aria-pressed={group === g} onClick={() => setGroup(g)}>
            {t(`blocks.groups.${g}`)}
          </S.Chip>
        ))}
      </S.Chips>
      <S.Grid aria-label={t('blocks.catalog.label')}>
        {shown.map((b) => {
          const Icon = ICONS[b.id];
          return (
            <li key={b.id}>
              <S.Card
                type="button"
                aria-pressed={open === b.id}
                onClick={() => setOpen(open === b.id ? null : b.id)}
              >
                <Icon aria-hidden />
                <b>{t(`blocks.names.${b.id}`)}</b>
                <S.Id>{b.id}</S.Id>
              </S.Card>
            </li>
          );
        })}
      </S.Grid>
      {selected ? (
        <BlockDetail entry={selected} onClose={() => setOpen(null)} />
      ) : (
        <S.Hint>{t('blocks.catalog.pick')}</S.Hint>
      )}
      <S.Rule>
        <b>{t('blocks.catalog.rule')}</b> {t('blocks.catalog.ruleText')}
      </S.Rule>
    </S.Wrap>
  );
}
