import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { useErrorMessage } from '../../../hooks/useErrorMessage';
import { useToast } from '../../../hooks/useToast';
import { agentKeys, type Agent } from '../../../services/api/agents';
import { installSkillPack } from '../../../services/api/skillPacks';
import { ApiError } from '../../../services/api/client';
import { assignSkill, skillKeys } from '../../../services/api/skills';
import type { SkillMatch } from '../../../services/api/skillSearch';

/** Installs one skill of a package, if it is not here, and gives it to the agent, if any. */
export function useTakeSkill(agent?: Agent) {
  const { t } = useTranslation();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: async (match: SkillMatch) => {
      let { slug, allowed } = match;
      if (!match.installed && match.pack) {
        const { here } = await installSkillPack(match.pack, [match.slug]);
        const mine = here.find((s) => s.pack_slug === match.slug);
        if (mine) ({ slug, allowed } = mine);
      }
      if (agent) await assignSkill(slug, agent.handle, true);
      return { slug, allowed };
    },
    onSuccess: ({ slug, allowed }) => {
      const said = !allowed ? 'off' : agent ? 'given' : 'installed';
      toast(t(`skills.similar.done.${said}`, { skill: slug, name: agent?.display_name }));
    },
    onError: (e, match) => {
      // It came with a link and nobody can vouch for it: its page says why, and asks.
      if (e instanceof ApiError && e.problem.type.endsWith('/skill_pack_needs_ok')) {
        toast(t('skills.link.look', { name: match.pack_name }));
        void navigate({ to: '/skills', search: { tab: 'packs', pack: match.pack ?? undefined } });
      } else toast(errorMessage(e), 'error');
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: skillKeys.all }),
        agent && queryClient.invalidateQueries({ queryKey: agentKeys.history(agent.handle) }),
      ]),
  });
}
