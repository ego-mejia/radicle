import { Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { BranchStage } from '../../../types';
import * as S from './style';

/** How far a branch is; without a stage, it is merged. */
export function StageChip({ stage }: { stage?: BranchStage | null }) {
  const { t } = useTranslation();
  return (
    <S.Chip $stage={stage ?? 'merged'}>
      {stage ? null : <Check aria-hidden />}
      {t(stage ? `blocks.branches.stages.${stage}` : 'blocks.branches.merged')}
    </S.Chip>
  );
}
