import {
  CircleCheck,
  CircleDot,
  GitMerge,
  GitPullRequest,
  GitPullRequestClosed,
  GitPullRequestDraft,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { GitHubItem } from '../../../../services/api/github';
import * as S from './style';

type Props = { item: Pick<GitHubItem, 'kind' | 'state' | 'draft'>; iconOnly?: boolean };

const ICONS = {
  issue: { open: CircleDot, closed: CircleCheck, merged: CircleCheck },
  pr: { open: GitPullRequest, closed: GitPullRequestClosed, merged: GitMerge },
};

/** Whether it is an issue or a pull request and how it is, with GitHub's drawings. */
export function ItemState({ item, iconOnly = false }: Props) {
  const { t } = useTranslation();
  const draft = item.draft && item.state === 'open';
  const Icon = draft ? GitPullRequestDraft : ICONS[item.kind][item.state];
  const label = draft ? t('github.draft') : t(`github.states.${item.kind}.${item.state}`);
  return (
    <S.State $state={draft ? 'draft' : item.state} title={iconOnly ? label : undefined}>
      <Icon aria-hidden />
      <S.Label $hidden={iconOnly}>{label}</S.Label>
    </S.State>
  );
}
