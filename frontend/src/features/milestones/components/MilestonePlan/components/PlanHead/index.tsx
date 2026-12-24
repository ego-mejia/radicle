import { useNavigate } from '@tanstack/react-router';
import {
  Check,
  Copy,
  Ellipsis,
  ExternalLink,
  FileText,
  History,
  PencilLine,
  Unlink,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../../../../../../components/ui/Badge';
import { Button } from '../../../../../../components/ui/Button';
import { Menu } from '../../../../../../components/ui/Menu';
import { Segmented } from '../../../../../../components/ui/Segmented';
import { formatDay } from '../../../../../../lib/format';
import { nodePath } from '../../../../../../services/api/folio';
import type { MilestonePlan } from '../../../../../../services/api/milestonePlans';
import * as S from './style';

type Props = {
  plan: MilestonePlan & { page: NonNullable<MilestonePlan['page']> };
  /** Reading the version that counts while there are changes. */
  counts: boolean;
  onCounts: (counts: boolean) => void;
  onValidate: () => void;
  onCopy: () => void;
  onPick: () => void;
  onUntie: () => void;
};

/** Whether it counts yet, who said so, and what to do with it. */
export function PlanHead({ plan, counts, onCounts, onValidate, onCopy, onPick, onUntie }: Props) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { page, draft, validated_version: version } = plan;
  const path = nodePath(page);
  const go = (to: string) => () => void navigate({ to });
  const wrote = draft && { who: draft.by ?? '', date: formatDay(draft.at), n: version?.number };
  return (
    <S.Head>
      <S.About>
        <S.Name>
          <h3>{page.title}</h3>
          <Badge tone={version ? 'accent' : 'neutral'}>
            {t(version ? 'milestones.plan.validated' : 'milestones.plan.draft')}
          </Badge>
          {version && draft && <Badge tone="warning">{t('milestones.plan.changed')}</Badge>}
        </S.Name>
        {version && (
          <p>
            {t('milestones.plan.validatedBy', {
              who: version.by,
              date: formatDay(version.at),
              n: version.number,
            })}
          </p>
        )}
        {wrote && (
          <p>{t(version ? 'milestones.plan.changedBy' : 'milestones.plan.writtenBy', wrote)}</p>
        )}
        {draft?.note && <S.Note>{draft.note}</S.Note>}
      </S.About>
      <S.Actions>
        {plan.can_validate && (
          <Button variant="primary" onClick={onValidate}>
            <Check aria-hidden />
            {t('milestones.plan.validate')}
          </Button>
        )}
        {version && (
          <Button variant={plan.can_validate ? 'secondary' : 'primary'} onClick={onCopy}>
            <Copy aria-hidden />
            {t('milestones.plan.copy')}
          </Button>
        )}
        <Menu
          align="end"
          trigger={
            <Button aria-label={t('milestones.plan.more')}>
              <Ellipsis aria-hidden />
            </Button>
          }
          items={[
            {
              key: 'open',
              label: t('milestones.plan.open'),
              icon: <ExternalLink aria-hidden />,
              onSelect: go(path),
            },
            {
              key: 'history',
              label: t('milestones.plan.versions'),
              icon: <History aria-hidden />,
              onSelect: go(`${path}/history`),
            },
            ...(plan.can_write
              ? [
                  {
                    key: 'edit',
                    label: t('milestones.plan.edit'),
                    icon: <PencilLine aria-hidden />,
                    onSelect: go(`${path}/edit`),
                  },
                  { key: 'line', separator: true as const },
                  {
                    key: 'page',
                    label: t('milestones.plan.otherPage'),
                    icon: <FileText aria-hidden />,
                    onSelect: onPick,
                  },
                  {
                    key: 'untie',
                    label: t('milestones.plan.untie'),
                    icon: <Unlink aria-hidden />,
                    danger: true,
                    onSelect: onUntie,
                  },
                ]
              : []),
          ]}
        />
      </S.Actions>
      {version && draft && (
        <Segmented
          label={t('milestones.plan.reading')}
          value={counts ? 'counts' : 'changes'}
          options={[
            { value: 'changes', label: t('milestones.plan.changes') },
            { value: 'counts', label: t('milestones.plan.counts', { n: version.number }) },
          ]}
          onChange={(next) => onCounts(next === 'counts')}
        />
      )}
    </S.Head>
  );
}
