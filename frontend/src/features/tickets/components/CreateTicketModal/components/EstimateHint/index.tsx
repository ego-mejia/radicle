import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useDebounced } from '../../../../../../hooks/useDebounced';
import { formatMinutes } from '../../../../../../lib/duration';
import { agentKeys, fetchAgents } from '../../../../../../services/api/agents';
import {
  estimateKeys,
  fetchCalibratedEstimate,
  type NewEstimate,
} from '../../../../../../services/api/estimates';
import type { ProjectDetail } from '../../../../../../services/api/types';
import * as S from './style';

type Props = { project: ProjectDetail | undefined; estimate: NewEstimate };

/** Under the estimate of a new ticket: how long it takes with agents, from closed tickets, and
 * that Rayo comments it when Rayo is on and works in the project (RAD-190). */
export function EstimateHint({ project, estimate }: Props) {
  const { t } = useTranslation();
  // As text, so the same values on the next render are the same value.
  const asked = JSON.parse(useDebounced(JSON.stringify(estimate), 400)) as NewEstimate;
  const { data } = useQuery({
    queryKey: estimateKeys.calibrated(project?.key ?? '', asked),
    queryFn: () => fetchCalibratedEstimate(project!.key, asked),
    enabled: Boolean(project) && asked.hours > 0,
    retry: false,
  });
  const { data: agents } = useQuery({ queryKey: agentKeys.all, queryFn: fetchAgents });
  if (!data || !(estimate.hours > 0)) return null;
  const rayo = agents?.find((a) => a.builtin && a.handle === 'rayo' && a.is_active);
  const comments = rayo && project?.members.some((m) => m.handle === rayo.handle);
  return (
    <S.Hint aria-live="polite">
      <b>
        {t('create.estimate.minutes', {
          likely: formatMinutes(data.agent_minutes),
          most: formatMinutes(data.agent_minutes_max),
        })}
      </b>{' '}
      {t(`reports.estimates.source.${data.source}`, { count: data.tickets })}
      {comments && ` ${t('create.estimate.rayo', { name: rayo.display_name })}`}
    </S.Hint>
  );
}
