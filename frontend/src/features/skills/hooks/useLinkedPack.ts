import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { useErrorMessage } from '../../../hooks/useErrorMessage';
import { useToast } from '../../../hooks/useToast';
import {
  addSkillPack,
  packKeys,
  removeSkillPackLink,
  type SkillPack,
} from '../../../services/api/skillPacks';

/** Reads a package from its link, and takes one off the list. */
export function useLinkedPack() {
  const { t } = useTranslation();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const open = (pack?: string) => navigate({ to: '/skills', search: { tab: 'packs', pack } });

  const read = useMutation({
    mutationFn: addSkillPack,
    onSuccess: (pack) => {
      queryClient.setQueryData(packKeys.detail(pack.id), pack);
      void queryClient.invalidateQueries({ queryKey: packKeys.all, exact: true });
      return open(pack.id);
    },
  });
  const forget = useMutation({
    mutationFn: (pack: SkillPack) => removeSkillPackLink(pack.id),
    onSuccess: async (_, pack) => {
      toast(t('skills.link.forgotten', { name: pack.repo }));
      await open();
      queryClient.removeQueries({ queryKey: packKeys.detail(pack.id) });
      return queryClient.invalidateQueries({ queryKey: packKeys.all, exact: true });
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  });
  return { read, forget };
}
