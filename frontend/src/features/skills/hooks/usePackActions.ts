import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useErrorMessage } from '../../../hooks/useErrorMessage';
import { useToast } from '../../../hooks/useToast';
import {
  allowSkill,
  installSkillPack,
  packKeys,
  uninstallSkillPack,
  updateSkillPack,
  type SkillPack,
} from '../../../services/api/skillPacks';
import { assignSkill, skillKeys } from '../../../services/api/skills';

/** What an admin does with a package and its skills; each one says how it went. */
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
  const uninstall = useMutation({
    mutationFn: () => uninstallSkillPack(pack.id),
    onSuccess: (gone) => {
      toast(t('skills.packs.uninstalled', { name: pack.name, count: gone.length }));
      return refresh();
    },
    onError,
  });
  const update = useMutation({
    mutationFn: (commit: string) => updateSkillPack(pack.id, commit),
    onSuccess: refresh,
    onError,
  });
  const allow = useMutation({
    mutationFn: ({ slug, on }: { slug: string; on: boolean }) => allowSkill(slug, on),
    onSuccess: refresh,
    onError,
  });
  const assign = useMutation({
    mutationFn: ({ slug, handle, on }: { slug: string; handle: string; on: boolean }) =>
      assignSkill(slug, handle, on),
    onSuccess: refresh,
    onError,
  });
  return { install, uninstall, update, allow, assign };
}
