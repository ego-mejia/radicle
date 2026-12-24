import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { formatMinutes } from '../../../../lib/duration';
import { formatCount } from '../../../../lib/format';
import { fetchFlowCost, flowTriggerKeys } from '../../../../services/api/flowTriggers';
import * as S from './style';

type Props = { slug: string; project: string; ticket?: string };

/** What the next run may take, before starting it, and what that comes from (RAD-197). */
export function RunCost({ slug, project, ticket }: Props) {
  const { t } = useTranslation();
  const { data } = useQuery({
    queryKey: flowTriggerKeys.cost(slug, project, ticket),
    queryFn: () => fetchFlowCost(slug, project, ticket),
    placeholderData: (before) => before,
  });
  if (!data) return null;
  const say = (what: 'time' | 'tokens', likely: string | null, most: string | null) =>
    likely && most && likely !== most
      ? t(`flows.cost.${what}`, { likely, most })
      : likely
        ? t(`flows.cost.${what}Only`, { likely })
        : most && t(`flows.cost.${what}Most`, { most });
  const time = (n: number | null) => (n === null ? null : formatMinutes(n));
  const count = (n: number | null) => (n === null ? null : formatCount(n));
  const costs = [
    say('time', time(data.minutes), time(data.minutes_max)),
    say('tokens', count(data.tokens), count(data.tokens_max)),
  ].filter(Boolean);
  return (
    <S.Cost>
      {costs.length > 0 && <b>{costs.join(' · ')}</b>}
      <span>{t(`flows.cost.basis.${data.basis}`, { count: data.runs })}</span>
    </S.Cost>
  );
}
