import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import type { BlockType } from '../../../../components/blocks/types';
import { BLOCK_ICONS } from '../../../../components/blocks/icons';
import { Badge } from '../../../../components/ui/Badge';
import { relativeTime } from '../../../../lib/format';
import type { CustomViewSummary } from '../../../../services/api/customViews';
import * as S from './style';

/** One saved view: what it is made of, whose it is and who else sees it. */
export function ViewCard({ view }: { view: CustomViewSummary }) {
  const { t } = useTranslation();
  const types = view.block_types as BlockType[];
  return (
    <S.Card>
      <Link to="/views/$id" params={{ id: view.id }}>
        <S.Blocks role="img" aria-label={types.map((b) => t(`blocks.names.${b}`)).join(', ')}>
          {types.slice(0, 6).map((type, i) => {
            const Icon = BLOCK_ICONS[type];
            return <Icon key={i} />;
          })}
          {types.length > 6 && <span>+{types.length - 6}</span>}
        </S.Blocks>
        <strong>{view.title}</strong>
        {view.description && <S.About>{view.description}</S.About>}
        <S.Foot>
          {!view.mine && <Badge>{t('customViews.by', { name: view.owner.display_name })}</Badge>}
          {view.mine && view.shared_with.length > 0 && (
            <Badge tone="accent">
              {t('customViews.shared', { count: view.shared_with.length })}
            </Badge>
          )}
          {view.mine && !view.shared_with.length && <Badge>{t('customViews.private')}</Badge>}
          {relativeTime(view.updated_at)}
        </S.Foot>
      </Link>
    </S.Card>
  );
}
