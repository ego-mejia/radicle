import type { ReactNode } from 'react';
import { BlockTabs } from '../BlockTabs';
import { Barlist } from '../Barlist';
import { Branches } from '../Branches';
import { ChartBlock } from '../ChartBlock';
import { seriesData } from '../ChartBlock/series';
import { Confirm } from '../Confirm';
import { DataTable } from '../DataTable';
import { Diff } from '../Diff';
import { Note } from '../Note';
import { Pipeline } from '../Pipeline';
import { Stepper } from '../Stepper';
import { TicketList } from '../TicketList';
import { Tiles } from '../Tiles';
import { Timeline } from '../Timeline';
import { Tree } from '../Tree';
import { Visuals } from '../Visuals';
import { Waves } from '../Waves';
import type { Block, ConfirmBlock, LeafBlock } from '../types';
import * as S from './style';

type Props = {
  block: Block;
  /** The reader's answer to a confirm block; in the chat, yes calls its tool. */
  onConfirm?: (block: ConfirmBlock, yes: boolean) => void;
};

function body(block: LeafBlock, onConfirm: Props['onConfirm']): ReactNode {
  switch (block.type) {
    case 'tiles':
      return <Tiles items={block.items} />;
    case 'barlist':
      return <Barlist items={block.items} unit={block.unit} />;
    case 'table':
      return <DataTable columns={block.columns} rows={block.rows} sort={block.sort} />;
    case 'list':
      return <TicketList tickets={block.tickets} empty={block.empty} />;
    case 'timeline':
      return <Timeline items={block.items} />;
    case 'stepper':
      return <Stepper steps={block.steps} />;
    case 'tree':
      return <Tree root={block.root} />;
    case 'diff':
      return (
        <Diff
          before={block.before.text}
          after={block.after.text}
          labels={[block.before.label, block.after.label]}
        />
      );
    case 'pipeline':
      return <Pipeline input={block.input} steps={block.steps} output={block.output} />;
    case 'waves':
      return <Waves waves={block.waves} />;
    case 'branches':
      return <Branches trunk={block.trunk} bases={block.bases} />;
    case 'visuals':
      return <Visuals items={block.items} />;
    case 'note':
      return <Note tone={block.tone} text={block.text} />;
    case 'confirm':
      return (
        <Confirm
          ask={block.ask}
          yes={block.yes}
          no={block.no}
          onAnswer={(yes) => onConfirm?.(block, yes)}
        />
      );
    default:
      return null;
  }
}

/** Any block of the kit from its data, the same in a Docs page and in a view in the chat. */
export function BlockView({ block, onConfirm }: Props) {
  if (block.type === 'bars' || block.type === 'line') {
    return (
      <ChartBlock
        kind={block.type === 'bars' ? 'bar' : 'line'}
        title={block.title}
        data={seriesData(block.x, block.series)}
        stacked={block.type === 'bars' && block.stacked}
        goal={block.goal}
      />
    );
  }
  if (block.type === 'tabs') {
    return (
      <BlockTabs
        tabs={block.tabs}
        render={(leaf) => <BlockView block={leaf} onConfirm={onConfirm} />}
      />
    );
  }
  const title = 'title' in block ? block.title : null;
  return (
    <S.Block data-block={block.type}>
      {title ? <S.Title>{title}</S.Title> : null}
      {body(block, onConfirm)}
    </S.Block>
  );
}
