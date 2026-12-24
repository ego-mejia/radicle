import { TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../components/ui/Button';
import { Field, FormError } from '../../../../components/ui/Field';
import { Input, Textarea } from '../../../../components/ui/Input';
import { Modal } from '../../../../components/ui/Modal';
import { Switch } from '../../../../components/ui/Switch';
import type { BranchPart, NewPull, RepoBranches } from '../../../../services/api/branches';
import * as S from './style';

type Props = {
  repo: RepoBranches;
  part: BranchPart & { pull_draft: NonNullable<BranchPart['pull_draft']> };
  busy: boolean;
  error: string | null;
  onOpen: (pull: NewPull) => void;
  onClose: () => void;
};

/** What the pull request will say, to read and change it before it goes out. */
export function PullDialog({ repo, part, busy, error, onOpen, onClose }: Props) {
  const { t } = useTranslation();
  const [title, setTitle] = useState(part.pull_draft.title);
  const [body, setBody] = useState(part.pull_draft.body);
  const [draft, setDraft] = useState(false);
  const { branch, base } = part;
  return (
    <Modal
      open
      width={620}
      onOpenChange={(next) => !next && onClose()}
      title={t('branches.pull.title', { base })}
      footer={
        <>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button
            variant="primary"
            disabled={!title.trim() || busy}
            onClick={() => onOpen({ repo: repo.repo, branch, title, body, draft })}
          >
            {t('branches.pull.open')}
          </Button>
        </>
      }
    >
      <S.Path>
        <code>{branch}</code> → <code>{base}</code>
      </S.Path>
      {repo.private === false && (
        <S.Public role="note">
          <TriangleAlert aria-hidden />
          <span>{t('github.public', { repo: repo.full_name })}</span>
        </S.Public>
      )}
      <Field label={t('github.issueTitle')}>
        <Input value={title} maxLength={256} onChange={(e) => setTitle(e.target.value)} />
      </Field>
      <Field
        label={t('github.issueBody')}
        hint={t('github.issueHint', { repo: repo.full_name, login: repo.login })}
      >
        <Textarea rows={8} value={body} onChange={(e) => setBody(e.target.value)} />
      </Field>
      <Switch checked={draft} onChange={setDraft}>
        {t('branches.pull.draft')}
      </Switch>
      <FormError>{error}</FormError>
    </Modal>
  );
}
