import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useErrorMessage } from '../../../hooks/useErrorMessage';
import { useToast } from '../../../hooks/useToast';
import { patchTicket } from '../../../services/api/tickets';
import type { PlannedTicket } from '../../../services/api/milestoneWaves';

/** Puts a ticket in a wave; null sends it back to where its links say. */
export function useMoveWave() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  return useMutation({
    mutationFn: ({ ticket, wave }: { ticket: PlannedTicket; wave: number | null }) =>
      patchTicket(ticket.key, ticket.version, { wave }),
    onSuccess: (_, { ticket, wave }) =>
      toast(
        wave === null
          ? t('milestones.waves.followed', { key: ticket.key })
          : t('milestones.waves.moved', { key: ticket.key, wave }),
      ),
    onError: (error) => toast(errorMessage(error), 'error'),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['tickets'] }),
  });
}
