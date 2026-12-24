import { useTranslation } from 'react-i18next';
import type { MilestonePlan } from '../../../../../../services/api/milestonePlans';
import { DiffBlocks } from '../../../../../folio/components/DiffView';
import * as S from './style';

type Blocks = MilestonePlan['changes'];
type Part = { folded: boolean; blocks: Blocks };

/** What changes, under its heading, and what stays, folded. */
function parts(blocks: Blocks): Part[] {
  const out: Part[] = [];
  let same: Blocks = [];
  for (const block of blocks) {
    if (block.op === 'equal') {
      same.push(block);
      continue;
    }
    const heading = same.map((b) => b.block.type).lastIndexOf('heading');
    if (heading >= 0)
      out.push(
        { folded: true, blocks: same.slice(0, heading) },
        { folded: false, blocks: [same[heading]!] },
      );
    out.push({ folded: true, blocks: same.slice(heading + 1) }, { folded: false, blocks: [block] });
    same = [];
  }
  return [...out, { folded: true, blocks: same }].filter((p) => p.blocks.length);
}

/** Only what changed since the version that counts; the rest is one click away. */
export function PlanChanges({ blocks }: { blocks: Blocks }) {
  const { t } = useTranslation();
  return parts(blocks).map((part, i) =>
    part.folded ? (
      <S.Same key={i}>
        <summary>{t('milestones.plan.same', { count: part.blocks.length })}</summary>
        <DiffBlocks blocks={part.blocks} />
      </S.Same>
    ) : (
      <DiffBlocks key={i} blocks={part.blocks} />
    ),
  );
}
