import { FolderGit2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SettingsCard } from '../../../../components/ui/SettingsCard';
import type { ProjectDetail } from '../../../../services/api/types';
import * as S from './style';

type Props = { project: ProjectDetail };

/** The project's Context: the repos where its code lives and the files agents read first. */
export function RepoList({ project }: Props) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<string | null>(null);

  return (
    <SettingsCard title={t('context.title', { key: project.key })} help={t('context.help')}>
      {project.repos.length === 0 && <S.Empty>{t('context.empty')}</S.Empty>}
      <S.List>
        {project.repos.map((repo) => (
          <S.Item key={repo.name}>
            <S.Head>
              <S.Toggle
                aria-expanded={open === repo.name}
                onClick={() => setOpen(open === repo.name ? null : repo.name)}
              >
                <FolderGit2 aria-hidden />
                <S.Name>
                  <strong>{repo.name}</strong>
                  <S.Meta>{[repo.default_branch, repo.note].filter(Boolean).join(' · ')}</S.Meta>
                </S.Name>
              </S.Toggle>
            </S.Head>
            {open === repo.name && (
              <S.Details>
                <dt>{t('context.url')}</dt>
                <dd>
                  <code>{repo.url}</code>
                </dd>
                <dt>{t('context.localPath')}</dt>
                <dd>{repo.local_path ? <code>{repo.local_path}</code> : t('context.noPath')}</dd>
                <dt>{t('context.reads')}</dt>
                <dd>
                  {repo.reads.length
                    ? repo.reads.map((file) => <code key={file}>{file}</code>)
                    : t('context.noReads')}
                </dd>
              </S.Details>
            )}
          </S.Item>
        ))}
      </S.List>
    </SettingsCard>
  );
}
