import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import { useMe } from '../../../../hooks/useMe';
import { useToast } from '../../../../hooks/useToast';
import {
  agentKeys,
  decidePromptVersion,
  fetchPromptVersions,
} from '../../../../services/api/agents';
import { Decide } from '../Decide';
import { Diff } from '../../../../components/blocks/Diff';
import * as S from './style';

type Props = { handle: string; number: number; name: string };

/** A proposed prompt against the one in use, with approve and reject. */
export function PromptReview({ handle, number, name }: Props) {
  const { t } = useTranslation();
  const me = useMe();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const { data: versions } = useQuery({
    queryKey: agentKeys.prompts(handle),
    queryFn: () => fetchPromptVersions(handle),
  });
  const decide = useMutation({
    mutationFn: (verdict: 'approve' | 'reject') => decidePromptVersion(handle, number, verdict),
    onSuccess: (v) => {
      void queryClient.invalidateQueries({ queryKey: agentKeys.all });
      toast(t(`approvals.done.${v.status === 'approved' ? 'approved' : 'rejected'}`));
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  });
  const proposed = versions?.find((v) => v.number === number);
  if (!proposed) return <PageSpinner />;
  const inUse = versions?.find((v) => v.status === 'approved');

  return (
    <S.Detail aria-label={t('approvals.detail')}>
      <S.Head>
        <div>
          <small>{t('approvals.kind.prompt')}</small>
          <h2>{t('approvals.promptOf', { name, n: number })}</h2>
          <p>
            {proposed.note || t('approvals.noNote')}
            {proposed.proposed_by ? ` · @${proposed.proposed_by}` : ''}
          </p>
        </div>
        <Decide
          canDecide={me.is_instance_admin && me.kind === 'human'}
          pending={decide.isPending}
          onApprove={() => decide.mutate('approve')}
          onReject={() => decide.mutate('reject')}
        />
      </S.Head>
      <h3>{inUse ? t('approvals.against', { n: inUse.number }) : t('approvals.first')}</h3>
      <Diff label={t('approvals.changes')} before={inUse?.body ?? ''} after={proposed.body} />
      <Link to="/agents/$handle" params={{ handle }} search={{ tab: 'prompt' }}>
        {t('approvals.openAgent', { name })}
      </Link>
    </S.Detail>
  );
}
