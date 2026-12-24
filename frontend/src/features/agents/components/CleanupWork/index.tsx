import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ScanSearch, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../../../../components/ui/Badge';
import { Button } from '../../../../components/ui/Button';
import { EmptyState } from '../../../../components/ui/EmptyState';
import { Field } from '../../../../components/ui/Field';
import { Select } from '../../../../components/ui/Input';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import { useToast } from '../../../../hooks/useToast';
import { relativeTime } from '../../../../lib/format';
import { fetchSpaces, folioKeys } from '../../../../services/api/folio';
import {
  type Cleanup,
  cleanupKeys,
  fetchCleanups,
  undoCleanup,
} from '../../../../services/api/folioCleanups';
import { CleanupChanges } from '../../../folio/components/CleanupChanges';
import { CleanupDialog } from '../../../folio/components/CleanupDialog';
import * as S from '../RulesWork/style';

function Plan({ plan }: { plan: Cleanup }) {
  const { t } = useTranslation();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const undo = useMutation({
    mutationFn: () => undoCleanup(plan.id),
    onSuccess: ({ changes }) => {
      void queryClient.invalidateQueries({ queryKey: ['folio'] });
      // What someone changed afterwards stays as they left it.
      const count = changes.filter((c) => c.state === 'applied').length;
      if (count) toast(t('folio.cleanup.undoneSome', { count }), 'error');
      else toast(t('folio.cleanup.undone'));
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  });
  return (
    <S.Card>
      <S.Head>
        <Badge tone={plan.status === 'pending' ? 'warning' : 'neutral'}>
          {t(`folio.cleanup.status.${plan.status}`)}
        </Badge>
        <h3>{plan.summary || t('folio.cleanup.count', { count: plan.changes.length })}</h3>
        <S.Keys>
          @{plan.decided_by ?? plan.proposed_by} ·{' '}
          {relativeTime(plan.decided_at ?? plan.created_at)}
        </S.Keys>
      </S.Head>
      <CleanupChanges plan={plan} />
      {plan.can_decide && plan.status === 'applied' && (
        <div>
          <Button onClick={() => undo.mutate()} disabled={undo.isPending}>
            <Undo2 aria-hidden />
            {t('folio.cleanup.undo')}
          </Button>
        </div>
      )}
      {plan.can_decide && plan.status === 'pending' && (
        <Link to="/approvals">{t('agents.rules.review')}</Link>
      )}
    </S.Card>
  );
}

/** What Atlas does, in one space of Docs: ask for a review, and what came of the last ones
 * (RAD-195). */
export function CleanupWork() {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const [picked, setPicked] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const { data: all, error: noSpaces } = useQuery({
    queryKey: folioKeys.spaces,
    queryFn: fetchSpaces,
  });
  const spaces = (all ?? []).filter((s) => s.permissions.includes('create'));
  const space = spaces.find((s) => s.key === picked) ?? spaces[0];
  const { data, error } = useQuery({
    queryKey: cleanupKeys.space(space?.key ?? ''),
    queryFn: () => fetchCleanups(space!.key),
    enabled: Boolean(space),
  });

  if (noSpaces) return <p role="alert">{errorMessage(noSpaces)}</p>;
  if (!all) return <PageSpinner />;
  if (!space) return <EmptyState plant="seed" title={t('folio.cleanup.noSpaces')} />;
  return (
    <>
      <S.Bar>
        <Field label={t('folio.cleanup.space')}>
          <Select value={space.key} onChange={(e) => setPicked(e.target.value)}>
            {spaces.map((s) => (
              <option key={s.key} value={s.key}>
                {s.name}
              </option>
            ))}
          </Select>
        </Field>
        <Button variant="primary" onClick={() => setAsking(true)}>
          <ScanSearch aria-hidden />
          {t('folio.cleanup.title', { space: space.name })}
        </Button>
      </S.Bar>
      {error ? (
        <p role="alert">{errorMessage(error)}</p>
      ) : !data ? (
        <PageSpinner />
      ) : data.length === 0 ? (
        <EmptyState
          plant="pot"
          title={t('folio.cleanup.none', { space: space.name })}
          text={t('folio.cleanup.noneText')}
        />
      ) : (
        <S.List>
          {data.map((p) => (
            <Plan key={p.id} plan={p} />
          ))}
        </S.List>
      )}
      {asking && <CleanupDialog space={space} onClose={() => setAsking(false)} />}
    </>
  );
}
