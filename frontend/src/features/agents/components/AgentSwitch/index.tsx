import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import { useToast } from '../../../../hooks/useToast';
import { adminKeys, patchUser } from '../../../../services/api/admin';
import { agentKeys, type Agent } from '../../../../services/api/agents';
import { Switch } from '../TasksTab/style';
import * as S from './style';

type Props = { agent: Agent; showState?: boolean };

/** Turns an agent on or off in one click (ADR 0056, D4). Off, its tokens stop working. */
export function AgentSwitch({ agent, showState = false }: Props) {
  const { t } = useTranslation();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const toggle = useMutation({
    mutationFn: (on: boolean) => patchUser(agent.handle, { is_active: on }),
    onSuccess: (_, on) => {
      void queryClient.invalidateQueries({ queryKey: agentKeys.all });
      void queryClient.invalidateQueries({ queryKey: adminKeys.users });
      toast(
        t(on ? 'agents.switch.turnedOn' : 'agents.switch.turnedOff', { name: agent.display_name }),
      );
    },
    onError: (error) => toast(errorMessage(error), 'error'),
  });
  return (
    <S.Wrap>
      <Switch
        checked={agent.is_active}
        disabled={toggle.isPending}
        aria-label={t('agents.switch.label', { name: agent.display_name })}
        onChange={(e) => toggle.mutate(e.target.checked)}
      />
      {showState && <span>{agent.is_active ? t('agents.switch.on') : t('agents.switch.off')}</span>}
    </S.Wrap>
  );
}
