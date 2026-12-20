import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Clock, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, IconButton } from '../../../../components/ui/Button';
import { FormError } from '../../../../components/ui/Field';
import { Input } from '../../../../components/ui/Input';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import { useMe } from '../../../../hooks/useMe';
import { useToast } from '../../../../hooks/useToast';
import {
  addAgentTask,
  agentKeys,
  deleteAgentTask,
  fetchAgentTasks,
  patchAgentTask,
  type Agent,
} from '../../../../services/api/agents';
import type { TicketSummary } from '../../../../services/api/types';
import { ViaMcp } from '../ViaMcp';
import * as S from './style';

type Props = { agent: Agent; tickets: TicketSummary[] };

/** What the agent does now, what is queued, and its standing tasks. */
export function TasksTab({ agent, tickets }: Props) {
  const { t } = useTranslation();
  const me = useMe();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const { data: tasks = [] } = useQuery({
    queryKey: agentKeys.tasks(agent.handle),
    queryFn: () => fetchAgentTasks(agent.handle),
  });
  const [form, setForm] = useState({ trigger: '', action: '' });
  const refresh = () => void queryClient.invalidateQueries({ queryKey: agentKeys.all });
  const onError = (e: unknown) => toast(errorMessage(e), 'error');
  const add = useMutation({
    mutationFn: () => addAgentTask(agent.handle, form),
    onSuccess: () => {
      refresh();
      setForm({ trigger: '', action: '' });
    },
  });
  const toggle = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) =>
      patchAgentTask(agent.handle, id, { enabled }),
    onSuccess: refresh,
    onError,
  });
  const remove = useMutation({
    mutationFn: (id: string) => deleteAgentTask(agent.handle, id),
    onSuccess: refresh,
    onError,
  });
  const now = tickets.filter((ticket) => ticket.status.category === 'in_progress');
  const queue = tickets.filter((ticket) => ticket.status.category === 'todo');
  const ticketRows = (list: TicketSummary[], empty: string) =>
    list.length ? (
      <S.Rows>
        {list.map((ticket) => (
          <S.Row key={ticket.key}>
            <Link to="/t/$key" params={{ key: ticket.key }}>
              {ticket.key}
            </Link>
            <div>
              <b>{ticket.title}</b>
              <small>{ticket.status.name}</small>
            </div>
          </S.Row>
        ))}
      </S.Rows>
    ) : (
      <S.Empty>{empty}</S.Empty>
    );

  return (
    <S.Layout>
      <div>
        <h3>{t('agents.tasks.now')}</h3>
        {ticketRows(now, t('agents.tasks.nothingNow'))}
        <h3>{t('agents.tasks.queue')}</h3>
        {ticketRows(queue, t('agents.tasks.nothingQueued'))}
      </div>
      <div>
        <h3>{t('agents.tasks.standing')}</h3>
        {tasks.length ? (
          <S.Rows>
            {tasks.map((task) => (
              <S.Row key={task.id}>
                <div>
                  <small>
                    <Clock aria-hidden />
                    {task.trigger}
                  </small>
                  <b>{task.action}</b>
                </div>
                <S.Switch
                  checked={task.enabled}
                  disabled={!me.is_instance_admin}
                  aria-label={t('agents.tasks.toggle', { action: task.action })}
                  onChange={(e) => toggle.mutate({ id: task.id, enabled: e.target.checked })}
                />
                {me.is_instance_admin && (
                  <IconButton
                    label={t('agents.tasks.remove', { action: task.action })}
                    onClick={() => remove.mutate(task.id)}
                  >
                    <Trash2 size={15} />
                  </IconButton>
                )}
              </S.Row>
            ))}
          </S.Rows>
        ) : (
          <S.Empty>{t('agents.tasks.noStanding')}</S.Empty>
        )}
        {me.is_instance_admin && (
          <S.Add
            onSubmit={(e) => {
              e.preventDefault();
              add.mutate();
            }}
          >
            <Input
              aria-label={t('agents.tasks.when')}
              placeholder={t('agents.tasks.whenHint')}
              value={form.trigger}
              onChange={(e) => setForm({ ...form, trigger: e.target.value })}
            />
            <Input
              aria-label={t('agents.tasks.what')}
              placeholder={t('agents.tasks.whatHint')}
              value={form.action}
              onChange={(e) => setForm({ ...form, action: e.target.value })}
            />
            <Button
              type="submit"
              disabled={!form.trigger.trim() || !form.action.trim() || add.isPending}
            >
              <Plus aria-hidden />
              {t('agents.tasks.add')}
            </Button>
          </S.Add>
        )}
        <FormError>{add.error ? errorMessage(add.error) : null}</FormError>
        <ViaMcp tools={['list_agent_tasks']} />
      </div>
    </S.Layout>
  );
}
