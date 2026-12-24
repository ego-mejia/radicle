import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Facts } from '../../../../components/ui/Facts';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import { useMe } from '../../../../hooks/useMe';
import { useToast } from '../../../../hooks/useToast';
import { correctionKeys, fetchVersionCorrections } from '../../../../services/api/corrections';
import {
  fetchSkill,
  fetchSkillVersion,
  moveSkillVersion,
  skillKeys,
  type SkillVersionDetail,
} from '../../../../services/api/skills';
import { CorrectionList } from '../../../agents/components/CorrectionList';
import { SkillTests } from '../../../skills/components/SkillTests';
import { Decide } from '../Decide';
import { Diff } from '../../../../components/blocks/Diff';
import * as S from '../PromptReview/style';

type Props = { slug: string; number: number; name: string };

/** The files that change, SKILL.md first: what each one says now and what it would say. */
function changed(from: SkillVersionDetail | undefined, to: SkillVersionDetail) {
  const text = (v: SkillVersionDetail | undefined, path: string) =>
    v?.files.find((f) => f.path === path)?.content.trimEnd() ?? '';
  const paths = [...new Set([...to.files, ...(from?.files ?? [])].map((f) => f.path))].sort(
    (a, b) => Number(b === 'SKILL.md') - Number(a === 'SKILL.md') || a.localeCompare(b),
  );
  return paths
    .map((path) => ({ path, before: text(from, path), after: text(to, path) }))
    .filter((f) => f.before !== f.after);
}

/** A skill version in review: its files against the approved ones, its tests, and the decision. */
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
  const learned = proposed?.corrections ?? 0;
  const { data: corrections } = useQuery({
    queryKey: correctionKeys.of(slug, number),
    queryFn: () => fetchVersionCorrections(slug, number),
    enabled: learned > 0,
  });
  const decide = useMutation({
    mutationFn: (step: 'approve' | 'reject') => moveSkillVersion(slug, number, step),
    onSuccess: (v) => {
      void queryClient.invalidateQueries({ queryKey: skillKeys.all });
      toast(t(`approvals.done.${v.status === 'approved' ? 'approved' : 'rejected'}`));
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  });
  if (!skill || !proposed || (approved && !inUse)) return <PageSpinner />;

  const passes = proposed.tests_passed !== null && {
    // Both ran the same cases, so the two numbers say what the new rules are worth.
    value:
      inUse?.tests_total === proposed.tests_total
        ? `${inUse.tests_passed} → ${proposed.tests_passed}`
        : proposed.tests_passed,
    label: t('approvals.learned.tests', { total: proposed.tests_total }),
  };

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
      {learned > 0 && (
        <Facts
          items={[
            { value: learned, label: t('approvals.learned.from', { count: learned }) },
            ...(passes ? [passes] : []),
            { value: approved ? `v${approved} → v${number}` : `v${number}`, label: name },
          ]}
        />
      )}
      <SkillTests slug={slug} version={proposed} />
      <h3>{approved ? t('approvals.against', { n: approved }) : t('approvals.first')}</h3>
      {changed(inUse, proposed).map((f, i) => (
        <S.File key={f.path} open={i === 0}>
          <summary>{f.path}</summary>
          <Diff
            label={`${t('approvals.changes')}: ${f.path}`}
            before={f.before}
            after={f.after}
            fold
          />
        </S.File>
      ))}
      {corrections && (
        <>
          <h3>{t('approvals.learned.title')}</h3>
          <CorrectionList items={corrections} />
          {learned > corrections.length && (
            <p>{t('approvals.learned.hidden', { count: learned - corrections.length })}</p>
          )}
        </>
      )}
      <Link to="/skills/$slug" params={{ slug }}>
        {t('approvals.openSkill', { name })}
      </Link>
    </S.Detail>
  );
}
