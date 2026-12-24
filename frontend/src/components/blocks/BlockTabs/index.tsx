import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Tabs } from '../../ui/Tabs';
import type { LeafBlock, TabsBlock } from '../types';
import * as S from './style';

type Props = Pick<TabsBlock, 'tabs'> & { render: (block: LeafBlock) => ReactNode };

/** Other blocks behind tabs, one tab at a time; tabs never hold more tabs. */
export function BlockTabs({ tabs, render }: Props) {
  const { t } = useTranslation();
  const [open, setOpen] = useState('0');
  const current = tabs[Number(open)] ?? tabs[0];
  return (
    <S.Wrap>
      <Tabs
        label={t('blocks.tabs.label')}
        value={open}
        onChange={setOpen}
        tabs={tabs.map((tab, i) => ({ id: String(i), label: tab.label }))}
      />
      <S.Panel role="tabpanel" aria-label={current?.label}>
        {current?.blocks.map((block, i) => (
          <div key={`${open}-${i}`}>{render(block)}</div>
        ))}
      </S.Panel>
    </S.Wrap>
  );
}
