import { FolderGit2, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, IconButton } from '../../../../components/ui/Button';
import { ConfirmDialog } from '../../../../components/ui/ConfirmDialog';
import { SettingsCard } from '../../../../components/ui/SettingsCard';
import { createRepo, patchRepo, removeRepo } from '../../../../services/api/projects';
import type { ProjectDetail, Repo, RepoCreate } from '../../../../services/api/types';
import { useSettingsMutation } from '../../../settings/hooks/useSettingsMutation';
import { RepoForm } from '../RepoForm';
import { RepoGitHub } from '../RepoGitHub';
import * as S from './style';

type Props = { project: ProjectDetail; editable: boolean };

/** The project's Context: the repos where its code lives and the files agents read first. */
export function RepoList({ project, editable }: Props) {
  const { t } = useTranslation();
  const key = project.key;
  const [open, setOpen] = useState<string | null>(null);
  // The repo being edited, or '' while linking a new one.
  const [editing, setEditing] = useState<string | null>(null);
  const [removing, setRemoving] = useState<Repo | null>(null);
  const close = () => setEditing(null);
  const create = useSettingsMutation(key, (body: RepoCreate) => createRepo(key, body), close);
  const patch = useSettingsMutation(
    key,
    (v: { name: string; body: RepoCreate }) => patchRepo(key, v.name, v.body),
    close,
  );
  const remove = useSettingsMutation(
    key,
    (name: string) => removeRepo(key, name),
    () => setRemoving(null),
  );

  return (
    <SettingsCard title={t('context.title', { key })} help={t('context.help')}>
      {project.repos.length === 0 && <S.Empty>{t('context.empty')}</S.Empty>}
      <S.List>
        {project.repos.map((repo) =>
          editing === repo.name ? (
            <li key={repo.name}>
              <RepoForm
                repo={repo}
                busy={patch.isPending}
                onCancel={close}
                onSave={(body) => patch.mutate({ name: repo.name, body })}
              />
            </li>
          ) : (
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
                {editable && (
                  <>
                    <IconButton
                      label={t('context.edit', { name: repo.name })}
                      onClick={() => setEditing(repo.name)}
                    >
                      <Pencil />
                    </IconButton>
                    <IconButton
                      label={t('context.remove', { name: repo.name })}
                      onClick={() => setRemoving(repo)}
                    >
                      <Trash2 />
                    </IconButton>
                  </>
                )}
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
                  <RepoGitHub project={key} repo={repo.name} />
                </S.Details>
              )}
            </S.Item>
          ),
        )}
      </S.List>
      {editable &&
        (editing === '' ? (
          <RepoForm busy={create.isPending} onCancel={close} onSave={(b) => create.mutate(b)} />
        ) : (
          <div>
            <Button onClick={() => setEditing('')}>{t('context.add')}</Button>
          </div>
        ))}
      <ConfirmDialog
        open={removing !== null}
        title={t('context.removeTitle')}
        message={t('context.removeMessage', { name: removing?.name ?? '', key })}
        confirmLabel={t('common.remove')}
        onConfirm={() => removing && remove.mutate(removing.name)}
        onCancel={() => setRemoving(null)}
      />
    </SettingsCard>
  );
}
