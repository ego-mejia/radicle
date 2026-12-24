import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Field } from '../../../../../../components/ui/Field';
import { Input, Select } from '../../../../../../components/ui/Input';
import type { FlowTriggerIn } from '../../../../../../services/api/flowTriggers';
import { fetchProjectGitHub, githubKeys } from '../../../../../../services/api/github';
import { EVENTS } from '../../../../lib/causes';
import { Muted } from '../../../Inspector/style';

type Props = {
  project: string;
  wanted: FlowTriggerIn;
  onPatch: (change: Partial<FlowTriggerIn>) => void;
};

/** Which repo connected to the project, and what has to happen in it. */
export function GitHubFields({ project, wanted, onPatch }: Props) {
  const { t } = useTranslation();
  const { data } = useQuery({
    queryKey: githubKeys.project(project),
    queryFn: () => fetchProjectGitHub(project),
  });
  const repos = data?.repos.flatMap((r) => (r.connection ? [r.full_name] : []));
  // One repo is the one, without asking.
  const only = !wanted.repo && repos?.length === 1 ? repos[0] : undefined;
  useEffect(() => {
    if (only) onPatch({ repo: only });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- onPatch is new in each render
  }, [only]);
  if (repos && !repos.length)
    return (
      <Muted>
        {t('flows.start.noRepos', { project })}{' '}
        <Link to="/p/$key/github" params={{ key: project }}>
          {t('flows.start.connect')}
        </Link>
      </Muted>
    );
  return (
    <>
      <Field label={t('flows.start.repo')}>
        <Select value={wanted.repo ?? ''} onChange={(e) => onPatch({ repo: e.target.value })}>
          <option value="">{t('flows.start.pick')}</option>
          {repos?.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </Select>
      </Field>
      <Field label={t('flows.start.happens')}>
        <Select
          value={wanted.kind}
          onChange={(e) => onPatch({ kind: e.target.value as FlowTriggerIn['kind'] })}
        >
          {EVENTS.map((event) => (
            <option key={event} value={event}>
              {t(`flows.start.event.${event.replace('github.', '')}`)}
            </option>
          ))}
        </Select>
      </Field>
      {wanted.kind === 'github.push' && (
        <Field label={t('flows.start.branch')} hint={t('flows.start.branchHint')}>
          <Input
            value={wanted.branch ?? ''}
            placeholder="main"
            onChange={(e) => onPatch({ branch: e.target.value })}
          />
        </Field>
      )}
    </>
  );
}
