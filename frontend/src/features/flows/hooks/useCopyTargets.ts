import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useMe } from '../../../hooks/useMe';
import { fetchProjects, projectKeys } from '../../../services/api/projects';
import { flowAccess } from '../lib/access';

export type CopyTarget = {
  /** A project's key, or null for a template everyone sees. */
  to: string | null;
  label: string;
  /** Whether you may publish there, so the copy works at once. */
  publish: boolean;
};

/** Where you may save a copy of a flow (services/flows.py). */
export function useCopyTargets(): CopyTarget[] {
  const { t } = useTranslation();
  const me = useMe();
  const { data } = useQuery({
    queryKey: projectKeys.list(false),
    queryFn: () => fetchProjects(false),
  });
  const shared = flowAccess({ project: null }, undefined, undefined, me);
  return [
    ...(shared.edit
      ? [{ to: null, label: t('flows.copy.everyone'), publish: shared.publish }]
      : []),
    ...(data ?? []).flatMap((p) => {
      const access = flowAccess({ project: p.key }, p.key, p.role, me);
      return access.edit
        ? [{ to: p.key, label: `${p.key} · ${p.name}`, publish: access.publish }]
        : [];
    }),
  ];
}
