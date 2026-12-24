import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { AskAgent } from '../../../../components/blocks/AskAgent';
import { cleanupKeys, fetchCleanupScan } from '../../../../services/api/folioCleanups';

type Props = {
  space: { key: string; name: string };
  onClose: () => void;
};

/** Before asking Atlas to tidy a space (RAD-195). */
export function CleanupDialog({ space, onClose }: Props) {
  const { t } = useTranslation();
  const { data, error } = useQuery({
    queryKey: cleanupKeys.scan(space.key),
    queryFn: () => fetchCleanupScan(space.key),
  });
  return (
    <AskAgent
      title={t('folio.cleanup.title', { space: space.name })}
      intro={t('folio.cleanup.intro')}
      prompt={t('folio.cleanup.prompt', { space: space.name, key: space.key })}
      note={t('folio.cleanup.note')}
      about={
        data && {
          value: data.pages,
          label: t('folio.cleanup.flagged', { count: data.flagged }),
        }
      }
      estimate={data?.estimate}
      error={error}
      onClose={onClose}
    />
  );
}
