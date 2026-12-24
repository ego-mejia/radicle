import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArchiveRestore, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../components/ui/Button';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import { useToast } from '../../../../hooks/useToast';
import { formatDay } from '../../../../lib/format';
import { cleanupKeys, fetchTrash, restoreNode } from '../../../../services/api/folioCleanups';
import * as S from '../ArchivedList/style';

/** A space's trash (RAD-195): what you may put back, folded by default. It never empties. */
export function TrashList({ space }: { space: string }) {
  const { t } = useTranslation();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const trash = useQuery({ queryKey: cleanupKeys.trash(space), queryFn: () => fetchTrash(space) });
  const restore = useMutation({
    mutationFn: restoreNode,
    onSuccess: (node) => {
      void client.invalidateQueries({ queryKey: ['folio'] });
      toast(t('folio.organize.restored', { title: node.title }));
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  });

  const items = trash.data ?? [];
  if (items.length === 0) return null;
  return (
    <S.Section>
      <S.Toggle type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Trash2 aria-hidden />
        {t('folio.organize.trashSection', { count: items.length })}
      </S.Toggle>
      {open && (
        <S.List>
          {items.map((item) => (
            <li key={item.id}>
              <S.Text>
                <strong>{item.title}</strong>
                <small>
                  {item.merged_into
                    ? t('folio.organize.mergedInto', { title: item.merged_into.title })
                    : t('folio.organize.archivedBy', {
                        who: item.deleted_by ?? '—',
                        date: formatDay(item.deleted_at),
                      })}
                </small>
              </S.Text>
              <Button
                size="sm"
                onClick={() => restore.mutate(item.id)}
                disabled={restore.isPending}
                aria-label={t('folio.organize.restoreTitle', { title: item.title })}
              >
                <ArchiveRestore aria-hidden />
                {t('folio.organize.restore')}
              </Button>
            </li>
          ))}
        </S.List>
      )}
    </S.Section>
  );
}
