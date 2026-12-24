import { TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../../../components/ui/Button';
import { Field, FormError } from '../../../../../../components/ui/Field';
import { Input, Select, Textarea } from '../../../../../../components/ui/Input';
import { Modal } from '../../../../../../components/ui/Modal';
import { openGitHubIssue, type TicketGitHub } from '../../../../../../services/api/github';
import { useGitHubError } from '../../../../../github/hooks/useGitHubError';
import { useGitHubMutation } from '../../../../../github/hooks/useGitHubMutation';
import * as S from './style';

type Props = {
  ticketKey: string;
  repos: TicketGitHub['repos'];
  draft: NonNullable<TicketGitHub['draft']>;
  onClose: () => void;
  onOpened: (number: number) => void;
};

/** What will be published, to read and change it before it goes out. */
export function OpenIssueDialog({ ticketKey, repos, draft, onClose, onOpened }: Props) {
  const { t } = useTranslation();
  const errorText = useGitHubError();
  const [name, setName] = useState(repos[0]!.repo);
  const [title, setTitle] = useState(draft.title);
  const [body, setBody] = useState(draft.body);
  const target = repos.find((r) => r.repo === name) ?? repos[0]!;
  const open = useGitHubMutation(
    () => openGitHubIssue(ticketKey, { repo: target.repo, title, body }),
    ({ items }) => {
      const mine = items.filter((i) => i.repo === target.repo && i.kind === 'issue');
      onOpened(Math.max(...mine.map((i) => i.number)));
    },
    { quiet: true },
  );
  return (
    <Modal
      open
      width={620}
      onOpenChange={(next) => !next && onClose()}
      title={t('github.openIssue')}
      footer={
        <>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button
            variant="primary"
            disabled={!title.trim() || open.isPending}
            onClick={() => open.mutate(undefined)}
          >
            {t('github.publish')}
          </Button>
        </>
      }
    >
      {repos.length > 1 && (
        <Field label={t('github.repo')}>
          <Select value={target.repo} onChange={(e) => setName(e.target.value)}>
            {repos.map((r) => (
              <option key={r.repo} value={r.repo}>
                {r.full_name}
              </option>
            ))}
          </Select>
        </Field>
      )}
      {!target.private && (
        <S.Public role="note">
          <TriangleAlert aria-hidden />
          <span>{t('github.public', { repo: target.full_name })}</span>
        </S.Public>
      )}
      <Field label={t('github.issueTitle')}>
        <Input value={title} maxLength={256} onChange={(e) => setTitle(e.target.value)} />
      </Field>
      <Field
        label={t('github.issueBody')}
        hint={t('github.issueHint', { repo: target.full_name, login: target.login })}
      >
        <Textarea rows={10} value={body} onChange={(e) => setBody(e.target.value)} />
      </Field>
      <FormError>{open.error ? errorText(open.error) : null}</FormError>
    </Modal>
  );
}
