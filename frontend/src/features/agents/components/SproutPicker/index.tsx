import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { SPROUT_KINDS, type SproutKind } from '../../../../components/art/sprout';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import { useToast } from '../../../../hooks/useToast';
import { agentKeys, patchAgent, type Agent } from '../../../../services/api/agents';
import { AgentFigure } from '../AgentFigure';
import * as S from './style';

/** The sprout on the agent's figure (ADR 0050): its role suggests one, an admin picks another. */
export function SproutPicker({ agent }: { agent: Agent }) {
  const { t } = useTranslation();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const pick = useMutation({
    mutationFn: (sprout: SproutKind) => patchAgent(agent.handle, { sprout }),
    onSuccess: (saved) => {
      queryClient.setQueryData(agentKeys.detail(agent.handle), saved);
      void queryClient.invalidateQueries({ queryKey: agentKeys.all });
      toast(
        t('agents.sprout.saved', {
          name: saved.display_name,
          sprout: t(`agents.sprout.kinds.${saved.sprout}`),
        }),
      );
    },
    onError: (error) => toast(errorMessage(error), 'error'),
  });

  return (
    <S.Wrap role="radiogroup" aria-label={t('agents.sprout.label')}>
      <span aria-hidden>{t('agents.sprout.label')}</span>
      {SPROUT_KINDS.map((kind) => {
        const name = t(`agents.sprout.kinds.${kind}`);
        return (
          <S.Option
            key={kind}
            type="button"
            role="radio"
            aria-checked={agent.sprout === kind}
            aria-label={name}
            title={name}
            disabled={pick.isPending}
            onClick={() => agent.sprout !== kind && pick.mutate(kind)}
          >
            <AgentFigure color={agent.color} sprout={kind} size={30} />
          </S.Option>
        );
      })}
    </S.Wrap>
  );
}
