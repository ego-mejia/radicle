import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import type { Ticket, TicketPatch } from '../../../../../../services/api/types';
import { FieldRow, InlineInput } from '../FieldRow';
import * as S from './style';

type Props = {
  ticket: Ticket;
  patch: (body: Omit<TicketPatch, 'expected_version'>) => void;
  can: (field: string) => boolean;
};

const number = (value: string) => (value === '' ? null : Number(value));

/** How long the ticket takes with agents, and the wave of its milestone it goes in. */
export function AgentTime({ ticket, patch, can }: Props) {
  const { t } = useTranslation();
  const input = (
    field: 'agent_minutes' | 'agent_minutes_max' | 'wave',
    label: string,
    allowed: boolean,
    placeholder = '—',
  ) => (
    <InlineInput
      label={label}
      type="number"
      step="1"
      value={ticket[field]?.toString() ?? ''}
      disabled={!allowed}
      placeholder={placeholder}
      onCommit={(value) => patch({ [field]: number(value) })}
    />
  );
  return (
    <>
      <FieldRow label={t('ticket.fields.agentMinutes')}>
        {input('agent_minutes', t('ticket.fields.agentMinutes'), can('estimate_hours'))}
      </FieldRow>
      {ticket.agent_minutes !== null && (
        <FieldRow label={t('ticket.fields.agentMinutesMax')}>
          {input('agent_minutes_max', t('ticket.fields.agentMinutesMax'), can('estimate_hours'))}
        </FieldRow>
      )}
      {ticket.milestone && (
        <FieldRow label={t('ticket.fields.wave')}>
          <S.Wave>
            {input('wave', t('ticket.fields.wave'), can('milestone'), t('ticket.waveByLinks'))}
            <Link
              to="/p/$key/milestones/$name"
              params={{ key: ticket.project, name: ticket.milestone }}
            >
              {t('milestones.waves.see')}
            </Link>
          </S.Wave>
        </FieldRow>
      )}
    </>
  );
}
