import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../components/ui/Button';
import { Field, FormError } from '../../../../components/ui/Field';
import { Input } from '../../../../components/ui/Input';
import { Modal } from '../../../../components/ui/Modal';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import { asTicketKey } from '../../../../lib/format';
import { flowRunKeys, startFlow } from '../../../../services/api/flowRuns';
import type { Flow } from '../../../../services/api/flows';
import { searchTickets, ticketKeys } from '../../../../services/api/tickets';

type Props = { flow: Flow; project: string; onClose: () => void };

/** Runs the published version on a ticket, and opens it there. */
export function TryFlow({ flow, project, onClose }: Props) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const client = useQueryClient();
  const errorMessage = useErrorMessage();
  const [text, setText] = useState('');
  const key = asTicketKey(text);
  const q = `project = ${project} AND category != done ORDER BY updated DESC`;
  const { data } = useQuery({
    queryKey: ticketKeys.search(q),
    queryFn: () => searchTickets(q, undefined, 50),
  });
  const start = useMutation({
    mutationFn: () => startFlow(key!, flow.slug),
    onSuccess: (run) => {
      void client.invalidateQueries({ queryKey: flowRunKeys.ticket(run.ticket) });
      void navigate({ to: '/t/$key', params: { key: run.ticket } });
    },
  });
  const form = 'try-flow';
  return (
    <Modal
      open
      onOpenChange={(open) => !open && onClose()}
      title={t('flows.try.title', { name: flow.name })}
      width={460}
      footer={
        <>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="submit" form={form} variant="primary" disabled={!key || start.isPending}>
            {t('flows.try.start')}
          </Button>
        </>
      }
    >
      <form
        id={form}
        onSubmit={(e) => {
          e.preventDefault();
          if (key) start.mutate();
        }}
      >
        <Field
          label={t('flows.try.ticket')}
          hint={t('flows.try.hint', { number: flow.published_version })}
        >
          <Input
            autoFocus
            list="try-flow-tickets"
            value={text}
            placeholder={`${project}-12`}
            onChange={(e) => setText(e.target.value)}
          />
        </Field>
        <datalist id="try-flow-tickets">
          {data?.items.map((ticket) => (
            <option key={ticket.key} value={ticket.key}>
              {ticket.title}
            </option>
          ))}
        </datalist>
      </form>
      <FormError>{start.error && errorMessage(start.error)}</FormError>
    </Modal>
  );
}
