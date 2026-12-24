import { useParams } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { LoadFailed } from '../../../../components/ui/LoadFailed';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { can } from '../../../../lib/permissions';
import { ProjectHeader } from '../../../projects/components/ProjectHeader';
import { useProject } from '../../../projects/hooks/useProject';
import { RepoList } from '../../components/RepoList';
import * as S from './style';

/** The project's Context tab: what agents read before working on its code (RAD-167). */
export function ContextView() {
  const { t } = useTranslation();
  const { key } = useParams({ from: '/app/p/$key/context' });
  const { data: project, isPending, error, refetch } = useProject(key.toUpperCase());
  if (isPending) return <PageSpinner />;
  if (!project)
    return (
      <LoadFailed error={error} notFound={t('board.notFound')} onRetry={() => void refetch()} />
    );
  return (
    <>
      <ProjectHeader project={project} />
      <S.Page>
        <RepoList
          project={project}
          editable={can(project, 'project.settings') && !project.archived}
        />
      </S.Page>
    </>
  );
}
