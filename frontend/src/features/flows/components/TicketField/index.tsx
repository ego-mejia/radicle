import { useQuery } from '@tanstack/react-query';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Field } from '../../../../components/ui/Field';
import { Input } from '../../../../components/ui/Input';
import { searchTickets, ticketKeys } from '../../../../services/api/tickets';

type Props = {
  /** Suggests its open tickets; without it, the ones of all your projects. */
  project?: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  error?: string;
};

/** Paste or pick the ticket a flow works on. */
export function TicketField({ project, value, onChange, hint, error }: Props) {
  const { t } = useTranslation();
  const list = useId();
  const where = project ? `project = ${project} AND ` : '';
  const q = `${where}category != done ORDER BY updated DESC`;
  const { data } = useQuery({
    queryKey: ticketKeys.search(q),
    queryFn: () => searchTickets(q, undefined, 50),
  });
  return (
    <>
      <Field label={t('flows.try.ticket')} hint={hint} error={error}>
        <Input
          autoFocus
          list={list}
          value={value}
          placeholder={`${project ?? 'WEB'}-12`}
          onChange={(e) => onChange(e.target.value)}
        />
      </Field>
      <datalist id={list}>
        {data?.items.map((ticket) => (
          <option key={ticket.key} value={ticket.key}>
            {ticket.title}
          </option>
        ))}
      </datalist>
    </>
  );
}
