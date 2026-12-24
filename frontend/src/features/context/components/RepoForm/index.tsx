import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../components/ui/Button';
import { Field } from '../../../../components/ui/Field';
import { Input, Textarea } from '../../../../components/ui/Input';
import type { Repo, RepoCreate } from '../../../../services/api/types';
import { nameFromUrl } from './nameFromUrl';
import * as S from './style';

type Props = {
  repo?: Repo;
  busy?: boolean;
  onSave: (body: RepoCreate) => void;
  onCancel: () => void;
};

/** Link a repo, or edit a linked one. Only where it lives: never a token. */
export function RepoForm({ repo, busy = false, onSave, onCancel }: Props) {
  const { t } = useTranslation();
  const [url, setUrl] = useState(repo?.url ?? '');
  const [name, setName] = useState(repo?.name ?? '');
  const [branch, setBranch] = useState(repo?.default_branch ?? 'main');
  const [localPath, setLocalPath] = useState(repo?.local_path ?? '');
  const [note, setNote] = useState(repo?.note ?? '');
  const [reads, setReads] = useState((repo?.reads ?? ['CLAUDE.md']).join('\n'));

  return (
    <S.Form
      aria-label={repo ? t('context.edit', { name: repo.name }) : t('context.addTitle')}
      onSubmit={(e) => {
        e.preventDefault();
        onSave({
          name: name.trim() || nameFromUrl(url),
          url: url.trim(),
          default_branch: branch.trim() || 'main',
          local_path: localPath.trim() || null,
          note: note.trim(),
          reads: reads
            .split('\n')
            .map((line) => line.trim())
            .filter(Boolean),
        });
      }}
    >
      <S.Grid>
        <Field label={t('context.url')} hint={t('context.urlHint')}>
          <Input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://github.com/owner/app"
            autoFocus
          />
        </Field>
        <Field label={t('context.name')}>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={nameFromUrl(url) || 'app'}
          />
        </Field>
        <Field label={t('context.branch')}>
          <Input value={branch} onChange={(e) => setBranch(e.target.value)} />
        </Field>
        <Field label={t('context.localPath')} hint={t('context.localPathHint')}>
          <Input
            value={localPath}
            onChange={(e) => setLocalPath(e.target.value)}
            placeholder="~/code/app"
          />
        </Field>
      </S.Grid>
      <Field label={t('context.note')}>
        <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <Field label={t('context.reads')} hint={t('context.readsHint')}>
        <Textarea rows={3} value={reads} onChange={(e) => setReads(e.target.value)} />
      </Field>
      <S.Actions>
        <Button type="submit" variant="primary" disabled={!url.trim() || busy}>
          {repo ? t('common.save') : t('context.link')}
        </Button>
        <Button onClick={onCancel}>{t('common.cancel')}</Button>
      </S.Actions>
    </S.Form>
  );
}
