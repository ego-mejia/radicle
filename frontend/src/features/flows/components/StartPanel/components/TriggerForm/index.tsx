import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Play } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../../../components/ui/Button';
import { FormError } from '../../../../../../components/ui/Field';
import { useErrorMessage } from '../../../../../../hooks/useErrorMessage';
import { useToast } from '../../../../../../hooks/useToast';
import { formatDateTime, relativeTime } from '../../../../../../lib/format';
import type { FlowDetail } from '../../../../../../services/api/flows';
import {
  type FlowTrigger,
  type FlowTriggerIn,
  flowTriggerKeys,
  setFlowTrigger,
} from '../../../../../../services/api/flowTriggers';
import { WAYS, wayOf, type Way } from '../../../../lib/causes';
import { same } from '../../../../lib/same';
import * as S from '../../../Inspector/style';
import { RunCost } from '../../../RunCost';
import { UseFlow } from '../../../UseFlow';
import { AreaField } from '../AreaField';
import { GitHubFields } from '../GitHubFields';
import { ScheduleFields } from '../ScheduleFields';
import * as F from './style';

type Props = { flow: FlowDetail; project: string; trigger: FlowTrigger; canSet: boolean };

const ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;

/** What each way begins with, over what was already set. */
const FIRST: Record<Way, Partial<FlowTriggerIn>> = {
  manual: { kind: 'manual' },
  schedule: { kind: 'schedule', every: 'mon', at: '09:00', timezone: ZONE },
  github: { kind: 'github.push', branch: 'main' },
};

const asked = (from: FlowTrigger): FlowTriggerIn => {
  const { kind, every, at, timezone, repo, branch, area } = from;
  return { kind, every, at, timezone, repo, branch, area };
};

/** Chooses what starts the flow, says when it will and why it didn't, and runs it now. */
export function TriggerForm({ flow, project, trigger, canSet }: Props) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const saved = asked(trigger);
  const [wanted, setWanted] = useState(saved);
  const [running, setRunning] = useState(false);
  const way = wayOf(wanted.kind);
  const live = Boolean(flow.published_version);
  const off = !canSet || !live;
  // A push has no ticket of its own; a pull request or an issue may.
  const linked = way === 'github' && wanted.kind !== 'github.push';
  const patch = (change: Partial<FlowTriggerIn>) => setWanted((now) => ({ ...now, ...change }));
  // Drafts go to the Inbox, so they need no area.
  const placed = flow.ticket_type === 'draft' || Boolean(wanted.area);
  const ready =
    way === 'manual' || (placed && Boolean(way === 'schedule' ? wanted.at : wanted.repo));
  const save = useMutation({
    mutationFn: () =>
      setFlowTrigger(flow.slug, project, {
        ...wanted,
        branch: wanted.kind === 'github.push' ? wanted.branch?.trim() || null : null,
      }),
    onSuccess: (now) => {
      client.setQueryData(flowTriggerKeys.trigger(flow.slug, project), now);
      setWanted(asked(now));
      toast(t(now.kind === 'manual' ? 'flows.start.savedManual' : 'flows.start.saved'));
    },
  });
  return (
    <F.Form
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) save.mutate();
      }}
    >
      <S.Muted>{t('flows.start.about', { project })}</S.Muted>
      {trigger.problem && (
        <F.Problem role="alert">
          {t([`flows.start.problem.${trigger.problem}`, 'flows.start.problem.other'])}
        </F.Problem>
      )}
      <F.Ways disabled={off}>
        <legend>{t('flows.start.what')}</legend>
        {WAYS.map((w) => (
          <S.Choice key={w}>
            <input
              type="radio"
              name="flow-start"
              checked={way === w}
              onChange={() =>
                setWanted(
                  wayOf(saved.kind) === w ? saved : { ...saved, ...(FIRST[w] as FlowTriggerIn) },
                )
              }
            />
            <span>{t(`flows.start.way.${w}`)}</span>
          </S.Choice>
        ))}
      </F.Ways>
      {way !== 'manual' && (
        <F.Fields disabled={off}>
          {way === 'schedule' ? (
            <ScheduleFields wanted={wanted} onPatch={patch} />
          ) : (
            <GitHubFields project={project} wanted={wanted} onPatch={patch} />
          )}
          {flow.ticket_type !== 'draft' && (
            <AreaField
              project={project}
              value={wanted.area ?? ''}
              hint={t(linked ? 'flows.start.areaGithub' : 'flows.start.area')}
              onChange={(area) => patch({ area })}
            />
          )}
        </F.Fields>
      )}
      <FormError>{save.error && errorMessage(save.error)}</FormError>
      {!same(wanted, saved) ? (
        <Button type="submit" variant="primary" disabled={!ready || save.isPending}>
          {t('common.save')}
        </Button>
      ) : (
        <F.When>
          {trigger.next_run_at && (
            <li>{t('flows.start.next', { when: formatDateTime(trigger.next_run_at) })}</li>
          )}
          {trigger.last_run_at && (
            <li>{t('flows.start.last', { when: relativeTime(trigger.last_run_at) })}</li>
          )}
          {trigger.set_by && <li>{t('flows.start.by', { who: trigger.set_by })}</li>}
        </F.When>
      )}
      {off && <S.Muted>{t(live ? 'flows.start.who' : 'flows.try.publishFirst')}</S.Muted>}
      {live && (
        <F.Now>
          <Button type="button" onClick={() => setRunning(true)}>
            <Play aria-hidden />
            {t('flows.try.button')}
          </Button>
          <RunCost slug={flow.slug} project={project} />
        </F.Now>
      )}
      {running && <UseFlow flow={flow} project={project} onClose={() => setRunning(false)} />}
    </F.Form>
  );
}
