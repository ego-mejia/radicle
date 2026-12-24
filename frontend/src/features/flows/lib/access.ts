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
    return {
      edit: me.is_instance_admin,
      publish: me.is_instance_admin && person,
      copy: false,
      trigger: false,
    };
  const writes = role === 'member' || role === 'admin';
  // Says what starts it in the project, a template too (services/flow_triggers.py).
  const trigger = role === 'admin' && person;
  if (!flow.project) return { edit: false, publish: false, copy: writes, trigger };
  return { edit: writes, publish: trigger, copy: false, trigger };
}
