import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useErrorMessage } from '../../../hooks/useErrorMessage';
import { useToast } from '../../../hooks/useToast';
import { installSkillPack, packKeys, type SkillPack } from '../../../services/api/skillPacks';
import { skillKeys } from '../../../services/api/skills';

/** What an admin does with a package; each action says how it went. */
export function usePackActions(pack: SkillPack) {
  const { t } = useTranslation();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: skillKeys.all });
  const onError = (e: unknown) => toast(errorMessage(e), 'error');

  const install = useMutation({
    mutationFn: (skills?: string[]) => installSkillPack(pack.id, skills),
    onSuccess: (detail) => {
      queryClient.setQueryData(packKeys.detail(pack.id), detail);
      toast(t('skills.packs.installed', { name: pack.name }));
      return refresh();
    },
    onError,
  });
  return { install };
}
