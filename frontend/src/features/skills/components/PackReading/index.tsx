import { Loader, RefreshCw, TriangleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../components/ui/Button';
import type { PackLink } from '../../../../services/api/skillPacks';
import { useLinkedPack } from '../../hooks/useLinkedPack';
import * as S from './style';

/** A package whose link is being read: how many skills are reviewed, or why it could not be. */
export function PackReading({ link, admin }: { link: PackLink; admin: boolean }) {
  const { t } = useTranslation();
  const { read } = useLinkedPack();
  if (link.state === 'failed')
    return (
      <S.Box role="alert">
        <TriangleAlert aria-hidden size={18} />
        <div>
          <b>{t('skills.link.failed')}</b>
          <p>{link.error}</p>
        </div>
        {admin && (
          <Button size="sm" disabled={read.isPending} onClick={() => read.mutate(link.url)}>
            <RefreshCw aria-hidden />
            {t('skills.link.again')}
          </Button>
        )}
      </S.Box>
    );
  const said = link.total
    ? t('skills.link.reviewing', { done: link.done, total: link.total })
    : t('skills.link.reading');
  return (
    <S.Box role="status">
      <Loader aria-hidden size={18} className="turn" />
      <div>
        <b>{said}</b>
        <S.Track
          role="progressbar"
          aria-label={said}
          aria-valuemin={0}
          aria-valuemax={link.total || undefined}
          aria-valuenow={link.total ? link.done : undefined}
        >
          <i style={{ width: `${link.total ? (100 * link.done) / link.total : 0}%` }} />
        </S.Track>
        <p>{t('skills.link.wait')}</p>
      </div>
    </S.Box>
  );
}
