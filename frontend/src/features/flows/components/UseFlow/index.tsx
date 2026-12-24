import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../../../../components/ui/Badge';
import { Button } from '../../../../components/ui/Button';
import { Field, FormError } from '../../../../components/ui/Field';
import { Input } from '../../../../components/ui/Input';
import { Modal } from '../../../../components/ui/Modal';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import { asTicketKey, projectOf } from '../../../../lib/format';
import { agentKeys, fetchAgents } from '../../../../services/api/agents';
import { flowRunKeys, runFlowNow, startFlow } from '../../../../services/api/flowRuns';
import { fetchFlowVersion, flowKeys, type Flow } from '../../../../services/api/flows';
import { fetchSkills, skillKeys } from '../../../../services/api/skills';
import { changesOf } from '../../lib/changes';
import type { Stage } from '../../lib/definition';
import { Choice, Pair } from '../Inspector/style';
import { NodeFields } from '../NodeFields';
import { RunCost } from '../RunCost';
import { AreaField } from '../StartPanel/components/AreaField';
import { TicketField } from '../TicketField';
import * as S from './style';

type Props = {
  flow: Flow;
  project?: string;
  /** The ticket it is for, when it is already known. */
  ticket?: string;
  /** The milestone whose canvas it was opened from (RAD-199). */
  map?: string;
  onClose: () => void;
};

/** Runs the published version now, on a ticket or on a new one, and opens it live. Who does a
 * step, its skills and its instructions can change for this ticket alone; the flow stays as it
 * is (RAD-201). */
export function UseFlow({ flow, project, ticket, map, onClose }: Props) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const client = useQueryClient();
  const errorMessage = useErrorMessage();
  const [fresh, setFresh] = useState(false);
  const [text, setText] = useState(ticket ?? '');
  const [title, setTitle] = useState('');
  const [area, setArea] = useState('');
  const [patches, setPatches] = useState<Record<string, Partial<Stage>>>({});
  const key = asTicketKey(text);
  const inInbox = flow.ticket_type === 'draft';
  const ready = fresh ? Boolean(title.trim() && (inInbox || area)) : Boolean(key);
  const number = flow.published_version ?? 0;
  const at = flow.project ?? undefined;
  const version = useQuery({
    queryKey: flowKeys.version(flow.slug, at, number),
    queryFn: () => fetchFlowVersion(flow.slug, at, number),
  });
  const agents = useQuery({ queryKey: agentKeys.all, queryFn: fetchAgents });
  const skills = useQuery({ queryKey: skillKeys.all, queryFn: fetchSkills });
  const stages = version.data?.stages ?? [];
  const changes = changesOf(stages, patches);
  const start = useMutation({
    mutationFn: () =>
      fresh
        ? runFlowNow(flow.slug, project!, { title, area: area || null, changes })
        : startFlow(key!, flow.slug, changes),
    onSuccess: (run) => {
      void client.invalidateQueries({ queryKey: flowRunKeys.ticket(run.ticket) });
      void navigate({
        to: '/flows/$slug',
        params: { slug: flow.slug },
        search: { project: projectOf(run.ticket), ticket: run.ticket, map },
      });
    },
  });
  const form = 'use-flow';
  return (
    <Modal
      open
      onOpenChange={(open) => !open && onClose()}
      title={t('flows.try.title', { name: flow.name })}
      width={520}
      footer={
        <>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="submit" form={form} variant="primary" disabled={!ready || start.isPending}>
            {t('flows.try.start')}
          </Button>
        </>
      }
    >
      <S.Form
        id={form}
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) start.mutate();
        }}
      >
        {project && !ticket && (
          <Pair role="group" aria-label={t('flows.try.where')}>
            {[false, true].map((it) => (
              <Choice key={String(it)}>
                <input
                  type="radio"
                  name="use-flow-ticket"
                  checked={fresh === it}
                  onChange={() => setFresh(it)}
                />
                <span>{t(it ? 'flows.try.new' : 'flows.try.existing')}</span>
              </Choice>
            ))}
          </Pair>
        )}
        {fresh && project ? (
          <>
            <Field label={t('flows.try.what')} hint={t('flows.try.hint', { number })}>
              <Input
                autoFocus
                maxLength={200}
                value={title}
                placeholder={t('flows.try.example')}
                onChange={(e) => setTitle(e.target.value)}
              />
            </Field>
            {!inInbox && <AreaField project={project} value={area} onChange={setArea} />}
          </>
        ) : (
          <TicketField
            project={project}
            value={text}
            onChange={setText}
            hint={t('flows.try.hint', { number })}
          />
        )}
        {(project ?? key) && (
          <RunCost
            slug={flow.slug}
            project={!fresh && key ? projectOf(key) : project!}
            ticket={fresh ? undefined : (key ?? undefined)}
          />
        )}
        {stages.length > 0 && (
          <S.Steps>
            <h3>{t('flows.try.changes')}</h3>
            {stages.map((original) => {
              const stage = { ...original, ...patches[original.key] };
              const who = agents.data?.find((a) => a.handle === stage.agent);
              return (
                <S.Step key={stage.key}>
                  <summary>
                    <ChevronRight aria-hidden />
                    <b>{stage.name}</b>
                    {changes[stage.key] && <Badge tone="accent">{t('flows.try.changed')}</Badge>}
                    <small>{who?.display_name ?? stage.agent ?? stage.role}</small>
                  </summary>
                  <NodeFields
                    stage={stage}
                    agents={agents.data ?? []}
                    skills={skills.data ?? []}
                    readOnly={false}
                    onPatch={(patch) =>
                      setPatches((now) => ({
                        ...now,
                        [stage.key]: { ...now[stage.key], ...patch },
                      }))
                    }
                  />
                </S.Step>
              );
            })}
          </S.Steps>
        )}
      </S.Form>
      <FormError>{start.error && errorMessage(start.error)}</FormError>
    </Modal>
  );
}
