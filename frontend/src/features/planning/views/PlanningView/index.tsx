import { useQuery } from '@tanstack/react-query';
import { Navigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '../../../../components/ui/EmptyState';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { fetchProjects, projectKeys } from '../../../../services/api/projects';

/** /planning: the first project's roadmap; its tabs lead to Milestones and the sprint backlog. */
export function PlanningView() {
  const { t } = useTranslation();
  const { data: projects, isPending } = useQuery({
    queryKey: projectKeys.list(false),
    queryFn: () => fetchProjects(false),
  });
  if (isPending) return <PageSpinner />;
  const first = projects?.[0];
  if (!first) return <EmptyState plant="seed" title={t('nav.firstProject')} />;
  return <Navigate to="/p/$key/timeline" params={{ key: first.key }} search={{}} replace />;
}
