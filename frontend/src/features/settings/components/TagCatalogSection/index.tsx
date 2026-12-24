import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { SettingsCard } from '../../../../components/ui/SettingsCard';
import { Spinner } from '../../../../components/ui/Spinner';
import { fetchTagCatalog, tagKeys } from '../../../../services/api/tags';
import type { ProjectDetail } from '../../../../services/api/types';
import { TagCatalogEditor } from '../../../tags/components/TagCatalogEditor';

type Props = { project: ProjectDetail; isAdmin: boolean };

/** The project's tag catalog: its template's tags plus its own. */
export function TagCatalogSection({ project }: Props) {
  const { t } = useTranslation();
  const { data } = useQuery({
    queryKey: tagKeys.catalog(project.key),
    queryFn: () => fetchTagCatalog(project.key),
  });
  return (
    <SettingsCard title={t('tagCatalog.title')}>
      {data ? (
        <TagCatalogEditor rows={data.entries} template={data.template} showTickets />
      ) : (
        <Spinner />
      )}
    </SettingsCard>
  );
}
