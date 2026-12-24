import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import { useMe } from '../../../../hooks/useMe';
import { useToast } from '../../../../hooks/useToast';
import {
  fetchSkill,
  fetchSkillVersion,
  moveSkillVersion,
  skillKeys,
  type SkillVersionDetail,
} from '../../../../services/api/skills';
import { SkillTests } from '../../../skills/components/SkillTests';
import { Decide } from '../Decide';
import { Diff } from '../../../../components/blocks/Diff';
import * as S from '../PromptReview/style';

type Props = { slug: string; number: number; name: string };

const skillMd = (v?: SkillVersionDetail) => v?.files.find((f) => f.path === 'SKILL.md')?.content;

/** A skill version in review: its SKILL.md against the approved one, its tests, and the decision. */
export function SkillReview({ slug, number, name }: Props) {
  const { t } = useTranslation();
  const me = useMe();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const { data: skill } = useQuery({
    queryKey: skillKeys.detail(slug),
    queryFn: () => fetchSkill(slug),
  });
  const approved = skill?.approved_version;
  const { data: proposed } = useQuery({
    queryKey: skillKeys.version(slug, number),
    queryFn: () => fetchSkillVersion(slug, number),
  });
  const { data: inUse } = useQuery({
    queryKey: skillKeys.version(slug, approved ?? 0),
    queryFn: () => fetchSkillVersion(slug, approved!),
    enabled: !!approved,
  });
  const decide = useMutation({
    mutationFn: (step: 'approve' | 'reject') => moveSkillVersion(slug, number, step),
    onSuccess: (v) => {
      void queryClient.invalidateQueries({ queryKey: skillKeys.all });
      toast(t(`approvals.done.${v.status === 'approved' ? 'approved' : 'rejected'}`));
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  });
  if (!proposed || (approved && !inUse)) return <PageSpinner />;

  return (
    <S.Detail aria-label={t('approvals.detail')}>
      <S.Head>
        <div>
          <small>{t('approvals.kind.skill')}</small>
          <h2>
            {name} · v{number}
          </h2>
          <p>
            {proposed.note || t('approvals.noNote')}
            {proposed.created_by ? ` · @${proposed.created_by}` : ''}
          </p>
        </div>
        <Decide
          canDecide={me.is_instance_admin && me.kind === 'human'}
          pending={decide.isPending}
          onApprove={() => decide.mutate('approve')}
          onReject={() => decide.mutate('reject')}
        />
      </S.Head>
      <SkillTests slug={slug} version={proposed} />
      <h3>{approved ? t('approvals.against', { n: approved }) : t('approvals.first')}</h3>
      <Diff
        label={t('approvals.changes')}
        before={skillMd(inUse) ?? ''}
        after={skillMd(proposed) ?? ''}
      />
      <Link to="/skills/$slug" params={{ slug }}>
        {t('approvals.openSkill', { name })}
      </Link>
    </S.Detail>
  );
}
