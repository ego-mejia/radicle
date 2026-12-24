import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../../../../components/ui/Badge';
import { PageSpinner } from '../../../../components/ui/Spinner';
import {
  type Cleanup,
  type CleanupChange,
  cleanupKeys,
  fetchCleanupRewrite,
} from '../../../../services/api/folioCleanups';
import { DiffBlocks } from '../DiffView';
import * as S from './style';

const TONE = {
  trash: 'danger',
  archive: 'warning',
  merge: 'accent',
  move: 'neutral',
  rename: 'neutral',
} as const;

function Rewrite({ plan, index }: { plan: string; index: number }) {
  const { data } = useQuery({
    queryKey: cleanupKeys.rewrite(plan, index),
    queryFn: () => fetchCleanupRewrite(plan, index),
  });
  return data ? <DiffBlocks blocks={data.blocks} /> : <PageSpinner />;
}

function Page({ change: c }: { change: CleanupChange }) {
  const { t } = useTranslation();
  if (!c.page) return <S.Muted>{t('folio.cleanup.hidden')}</S.Muted>;
  const to = `/folio/p/${c.page.id}-${c.page.slug}`;
  const from = c.was ?? c.page.title;
  // The trash has no page to open, and a merged one leads to the page that kept it.
  const gone = c.state === 'applied' && c.action === 'trash';
  const target =
    c.action === 'merge'
      ? c.into?.title
      : c.action === 'move'
        ? (c.parent?.title ?? c.space ?? t('folio.organize.topLevel'))
        : c.action === 'rename'
          ? c.title
          : null;
  return (
    <>
      {gone ? <span>{from}</span> : <Link to={to}>{from}</Link>}
      {target && <S.Target> → {target}</S.Target>}
    </>
  );
}

type Props = {
  plan: Cleanup;
  /** Which ones are marked; without it, the table shows what happened to each. */
  picked?: ReadonlySet<number>;
  onToggle?: (index: number) => void;
};

function Change({ plan, index, picked, onToggle }: Props & { index: number }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const rewrite = useId();
  const c = plan.changes[index]!;
  const choosing = picked && onToggle;
  const action = t(`folio.cleanup.actions.${c.action}`);
  return (
    <>
      <S.Row $off={choosing ? !picked.has(index) : c.state === 'skipped'}>
        {choosing && (
          <td>
            <input
              type="checkbox"
              checked={picked.has(index)}
              onChange={() => onToggle(index)}
              aria-label={`${action}: ${c.was ?? t('folio.cleanup.hidden')}`}
            />
          </td>
        )}
        <td>
          <Badge tone={TONE[c.action]}>{action}</Badge>
        </td>
        <S.Name>
          <Page change={c} />
          {c.rewrites && plan.status === 'pending' && (
            <S.More
              type="button"
              aria-expanded={open}
              aria-controls={rewrite}
              onClick={() => setOpen(!open)}
            >
              {open ? (
                <ChevronDown size={14} aria-hidden />
              ) : (
                <ChevronRight size={14} aria-hidden />
              )}
              {t('folio.cleanup.rewrites', { title: c.into?.title ?? '' })}
            </S.More>
          )}
        </S.Name>
        <S.Why>{c.error ?? c.reason}</S.Why>
        {!choosing && <td>{t(`folio.cleanup.states.${c.state}`)}</td>}
      </S.Row>
      {open && (
        <S.Rewrite id={rewrite}>
          <td colSpan={4}>
            <Rewrite plan={plan.id} index={index} />
          </td>
        </S.Rewrite>
      )}
    </>
  );
}

/** The changes of a cleanup plan (RAD-195): what, to which page and why. */
export function CleanupChanges({ plan, picked, onToggle }: Props) {
  const { t } = useTranslation();
  return (
    <S.Scroll>
      <S.Table $choosing={Boolean(picked)}>
        <thead>
          <tr>
            {picked && <th aria-label={t('folio.cleanup.cols.pick')} />}
            <th>{t('folio.cleanup.cols.change')}</th>
            <th>{t('folio.cleanup.cols.page')}</th>
            <th>{t('folio.cleanup.cols.why')}</th>
            {!picked && <th>{t('folio.cleanup.cols.state')}</th>}
          </tr>
        </thead>
        <tbody>
          {plan.changes.map((_, i) => (
            <Change key={i} plan={plan} index={i} picked={picked} onToggle={onToggle} />
          ))}
        </tbody>
      </S.Table>
    </S.Scroll>
  );
}
