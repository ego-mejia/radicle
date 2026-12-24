import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../../../../../components/ui/Button';
import { fetchNode, folioKeys } from '../../../../../../../../services/api/folio';
import { PageSearch } from '../../../../../PageSearch';
import * as S from './style';

type Props = { node: string | null; error: string | null; onPick: (node: string | null) => void };

/** Pin a published page or post, or leave it empty for the newest labelled one. */
export function NodePicker({ node, error, onPick }: Props) {
  const { t } = useTranslation();
  const pinned = useQuery({
    queryKey: folioKeys.node(node ?? ''),
    queryFn: () => fetchNode(node ?? ''),
    enabled: Boolean(node),
  });

  return (
    <>
      <S.Current>
        <span>
          {node
            ? t('folio.homeEditor.config.pinned', { title: pinned.data?.title ?? '…' })
            : t('folio.homeEditor.config.newest')}
        </span>
        {node && (
          <Button size="sm" variant="ghost" onClick={() => onPick(null)}>
            {t('folio.homeEditor.config.unpin')}
          </Button>
        )}
      </S.Current>
      <PageSearch label={t('folio.homeEditor.config.pick')} error={error} onPick={onPick} />
    </>
  );
}
