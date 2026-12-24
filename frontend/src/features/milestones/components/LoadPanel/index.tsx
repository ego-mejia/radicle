import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BlockView } from '../../../../components/blocks/BlockView';
import { DataTable } from '../../../../components/blocks/DataTable';
import type { LeafBlock } from '../../../../components/blocks/types';
import { Button } from '../../../../components/ui/Button';
import type { MilestoneWaves } from '../../../../services/api/milestoneWaves';
import * as S from './style';

type Props = { plan: MilestoneWaves; blocks: LeafBlock[] };

/** How long each ticket of the milestone takes, as bars or as a table. */
export function LoadPanel({ plan, blocks }: Props) {
  const { t } = useTranslation();
  const [asTable, setAsTable] = useState(false);
  const columns = [
    { key: 'ticket', label: t('milestones.waves.ticket') },
    { key: 'type', label: t('milestones.waves.type') },
    { key: 'title', label: t('milestones.waves.title') },
    { key: 'likely', label: t('milestones.waves.likely'), align: 'right' as const },
    { key: 'most', label: t('milestones.waves.most'), align: 'right' as const },
    { key: 'hours', label: t('milestones.waves.hours'), align: 'right' as const },
  ];
  const rows = plan.waves.flatMap((wave) =>
    wave.tickets.map((ticket) => ({
      ticket: ticket.key,
      type: t(`ticket.types.${ticket.type}`),
      title: ticket.title,
      likely: ticket.minutes,
      most: ticket.minutes_max,
      hours: ticket.hours,
    })),
  );
  return (
    <S.Panel>
      <S.Head>
        <p>{plan.total.minutes !== null && t('milestones.waves.loadHint')}</p>
        <Button size="sm" aria-pressed={asTable} onClick={() => setAsTable(!asTable)}>
          {t(asTable ? 'milestones.waves.showChart' : 'milestones.waves.showTable')}
        </Button>
      </S.Head>
      {asTable ? (
        <DataTable
          columns={columns}
          rows={rows}
          sort={plan.total.minutes === null ? 'hours' : 'likely'}
        />
      ) : (
        blocks.map((block, i) => <BlockView key={i} block={block} />)
      )}
    </S.Panel>
  );
}
