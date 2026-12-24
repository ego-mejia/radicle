import type { Flow } from '../../../services/api/flows';
import type { Me, ProjectRole } from '../../../services/api/types';

/** Who changes a flow (services/flows.py): a project's, its members, and its admins publish
 * it; a template, the instance's admins. A template seen from a project is copied first. */
export function flowAccess(
  flow: Pick<Flow, 'project'>,
  project: string | undefined,
  role: ProjectRole | undefined,
  me: Pick<Me, 'is_instance_admin' | 'kind'>,
) {
  const person = me.kind === 'human';
  if (!project)
    return { edit: me.is_instance_admin, publish: me.is_instance_admin && person, copy: false };
  const writes = role === 'member' || role === 'admin';
  if (!flow.project) return { edit: false, publish: false, copy: writes };
  return { edit: writes, publish: role === 'admin' && person, copy: false };
}
