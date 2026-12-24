import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { SettingsCard } from '../../../../components/ui/SettingsCard';
import { Spinner } from '../../../../components/ui/Spinner';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import { useToast } from '../../../../hooks/useToast';
import { projectKeys } from '../../../../services/api/projects';
import { fetchTagCatalog, putTagCatalog, tagKeys } from '../../../../services/api/tags';
import type { ProjectDetail, TagEntry } from '../../../../services/api/types';
import { TagCatalogEditor } from '../../../tags/components/TagCatalogEditor';

type Props = { project: ProjectDetail; isAdmin: boolean };

/** The project's tag catalog: its template's tags plus its own. Saves on every change. */
export function TagCatalogSection({ project, isAdmin }: Props) {
  const { t } = useTranslation();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const { data } = useQuery({
    queryKey: tagKeys.catalog(project.key),
    queryFn: () => fetchTagCatalog(project.key),
  });
  const save = useMutation({
    mutationFn: (own: TagEntry[]) => putTagCatalog(project.key, own),
    onSuccess: async (catalog) => {
      queryClient.setQueryData(tagKeys.catalog(project.key), catalog);
      await queryClient.invalidateQueries({ queryKey: projectKeys.fields(project.key) });
      toast(t('tagCatalog.saved'));
    },
    onError: (error) => toast(errorMessage(error), 'error'),
  });

  return (
    <SettingsCard title={t('tagCatalog.title')}>
      {data ? (
        <TagCatalogEditor
          rows={data.entries}
          own={data.own}
          onChange={(own) => save.mutate(own)}
          editable={isAdmin && !project.archived && !save.isPending}
          template={data.template}
          fileName={project.key.toLowerCase()}
          showTickets
        />
      ) : (
        <Spinner />
      )}
    </SettingsCard>
  );
}
