import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ButtonLink } from '../../../../components/ui/Button';
import { fetchProjectGitHub, githubKeys } from '../../../../services/api/github';

/** For a repo on GitHub, whether it is connected, and the way to connect it. */
export function RepoGitHub({ project, repo }: { project: string; repo: string }) {
  const { t } = useTranslation();
  const { data } = useQuery({
    queryKey: githubKeys.project(project),
    queryFn: () => fetchProjectGitHub(project),
  });
  const here = data?.repos.find((r) => r.name === repo);
  if (!here) return null;
  return (
    <>
      <dt>GitHub</dt>
      <dd>
        <ButtonLink size="sm" to="/p/$key/github" params={{ key: project }}>
          {t(here.connection ? 'github.seeItems' : 'github.connectRepo')}
        </ButtonLink>
      </dd>
    </>
  );
}
