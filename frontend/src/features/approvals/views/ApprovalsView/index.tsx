import { useQuery } from '@tanstack/react-query';
import { BookOpen, Brush, MessageSquareText, Puzzle, Timer, Workflow } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '../../../../components/ui/EmptyState';
import { PageTitle } from '../../../../components/ui/PageTitle';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { relativeTime } from '../../../../lib/format';
import { fetchFolioMe, folioKeys } from '../../../../services/api/folio';
import { SubmissionReview } from '../../../folio/components/SubmissionReview';
import { CleanupReview } from '../../components/CleanupReview';
import { EstimateReview } from '../../components/EstimateReview';
import { FlowStepReview } from '../../components/FlowStepReview';
import { PromptReview } from '../../components/PromptReview';
import { SkillReview } from '../../components/SkillReview';
import { useApprovals, type Approval } from '../../lib/approvals';
import * as S from './style';

const ICON = {
  prompt: MessageSquareText,
  skill: Puzzle,
  docs: BookOpen,
  flow: Workflow,
  estimate: Timer,
  cleanup: Brush,
};

function Detail({ item }: { item: Approval }) {
  const { data: folio } = useQuery({ queryKey: folioKeys.me, queryFn: fetchFolioMe });
  if (item.kind === 'prompt')
    return <PromptReview handle={item.handle} number={item.number} name={item.title} />;
  if (item.kind === 'skill')
    return <SkillReview slug={item.slug} number={item.number} name={item.title} />;
  if (item.kind === 'flow') return <FlowStepReview item={item.flow} />;
  if (item.kind === 'estimate') return <EstimateReview item={item.estimate} />;
  if (item.kind === 'cleanup') return <CleanupReview item={item.cleanup} />;
  return <SubmissionReview id={item.submission} canDecide={folio?.role === 'admin'} />;
}

/** /approvals: everything waiting for a person, list on the left and evidence on the right. */
export function ApprovalsView() {
  const { t } = useTranslation();
  const { items, isPending } = useApprovals();
  const [picked, setPicked] = useState<string | null>(null);
  const index = Math.max(
    0,
    items.findIndex((i) => i.id === picked),
  );
  const selected = items[index];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (
        e.metaKey ||
        e.ctrlKey ||
        el?.isContentEditable ||
        /INPUT|TEXTAREA|SELECT/.test(el?.tagName ?? '')
      )
        return;
      const step = e.key === 'j' ? 1 : e.key === 'k' ? -1 : 0;
      const next = items[index + step];
      if (step && next) setPicked(next.id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [items, index]);

  if (isPending) return <PageSpinner />;
  return (
    <S.Page data-tour="approvals.inbox">
      <PageTitle
        title={t('approvals.title')}
        subtitle={t('approvals.subtitle', { count: items.length })}
      />
      {items.length === 0 || !selected ? (
        <EmptyState plant="seed" title={t('approvals.empty')} />
      ) : (
        <S.Layout>
          <S.List aria-label={t('approvals.list')}>
            {items.map((item) => {
              const Icon = ICON[item.kind];
              return (
                <li key={item.id}>
                  <S.Item
                    type="button"
                    aria-current={item.id === selected.id ? 'true' : undefined}
                    onClick={() => setPicked(item.id)}
                  >
                    <Icon aria-hidden />
                    <span>
                      <b>{item.title}</b>
                      <small>
                        {t(`approvals.kind.${item.kind}`)}
                        {item.who ? ` · @${item.who}` : ''} · {relativeTime(item.at)}
                      </small>
                      {item.note && <em>{item.note}</em>}
                    </span>
                  </S.Item>
                </li>
              );
            })}
          </S.List>
          <Detail key={selected.id} item={selected} />
        </S.Layout>
      )}
      <S.Keys>{t('approvals.keys')}</S.Keys>
    </S.Page>
  );
}
