import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FolderKanban, ShieldCheck, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Avatar } from '../../../../components/ui/Avatar';
import { Button, IconButton } from '../../../../components/ui/Button';
import { Select } from '../../../../components/ui/Input';
import { Modal } from '../../../../components/ui/Modal';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import { useToast } from '../../../../hooks/useToast';
import {
  customViewKeys,
  shareCustomView,
  type CustomViewSummary,
} from '../../../../services/api/customViews';
import { fetchPlanPeople, planViewKeys } from '../../../../services/api/planningViews';
import { fetchProjects, projectKeys } from '../../../../services/api/projects';
import * as S from './style';

type Share = CustomViewSummary['shared_with'][number];
type Props = { view: CustomViewSummary; onClose: () => void };

const idOf = (s: Pick<Share, 'kind' | 'name'>) => `${s.kind}:${s.name}`;

/** Who may open a saved view: people one by one, or everyone in a project. Each change saves
 * at once, and each reader gets the view with their own tickets. */
export function ShareView({ view, onClose }: Props) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const [shares, setShares] = useState(view.shared_with);
  const [picked, setPicked] = useState('');
  const known = useQuery({ queryKey: planViewKeys.people, queryFn: fetchPlanPeople });
  const projects = useQuery({
    queryKey: projectKeys.list(false),
    queryFn: () => fetchProjects(false),
  });
  const save = useMutation({
    mutationFn: (next: Share[]) => {
      const of = (kind: Share['kind']) => next.filter((s) => s.kind === kind).map((s) => s.name);
      return shareCustomView(view.id, { people: of('user'), projects: of('project') });
    },
    onSuccess: (saved) => {
      setShares(saved.shared_with);
      void client.invalidateQueries({ queryKey: customViewKeys.list });
      void client.invalidateQueries({ queryKey: ['tickets', 'custom-view', view.id] });
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  });
  const taken = new Set([...shares.map(idOf), `user:${view.owner.handle}`]);
  const free = (all: Share[]) => all.filter((s) => !taken.has(idOf(s)));
  const people = free(
    (known.data?.people ?? []).map((p) => ({
      kind: 'user',
      name: p.handle,
      label: p.display_name,
    })),
  );
  const teams = free(
    (projects.data ?? []).map((p) => ({ kind: 'project', name: p.key, label: p.name })),
  );
  const kinds = new Map(known.data?.people.map((p) => [p.handle, p.kind]));
  const add = [...teams, ...people].find((s) => idOf(s) === picked);
  const options = (all: Share[]) =>
    all.map((s) => (
      <option key={idOf(s)} value={idOf(s)}>
        {s.kind === 'project' ? `${s.name} · ${s.label}` : s.label}
      </option>
    ));
  return (
    <Modal
      open
      onOpenChange={(open) => !open && onClose()}
      title={t('customViews.share.title', { name: view.title })}
      width={520}
      footer={
        <Button variant="primary" onClick={onClose}>
          {t('customViews.share.done')}
        </Button>
      }
    >
      <S.Form
        onSubmit={(e) => {
          e.preventDefault();
          if (add) save.mutate([...shares, add]);
          setPicked('');
        }}
      >
        <Select
          aria-label={t('customViews.share.who')}
          value={picked}
          onChange={(e) => setPicked(e.target.value)}
        >
          <option value="">{t('customViews.share.pick')}</option>
          {teams.length > 0 && (
            <optgroup label={t('customViews.share.projects')}>{options(teams)}</optgroup>
          )}
          {people.length > 0 && (
            <optgroup label={t('customViews.share.people')}>{options(people)}</optgroup>
          )}
        </Select>
        <Button type="submit" disabled={!add || save.isPending}>
          {t('common.add')}
        </Button>
      </S.Form>
      <S.List aria-label={t('customViews.share.seenBy')}>
        <li>
          <Avatar handle={view.owner.handle} name={view.owner.display_name} />
          <b>{view.owner.display_name}</b>
          <span>{t('customViews.share.owner')}</span>
        </li>
        {shares.map((s) => (
          <li key={idOf(s)}>
            {s.kind === 'user' ? (
              <Avatar handle={s.name} name={s.label} kind={kinds.get(s.name)} />
            ) : (
              <FolderKanban aria-hidden size={18} />
            )}
            <b>{s.label}</b>
            {s.kind === 'project' && (
              <span>{t('customViews.share.everyone', { key: s.name })}</span>
            )}
            <IconButton
              label={t('customViews.share.remove', { name: s.label })}
              disabled={save.isPending}
              onClick={() => save.mutate(shares.filter((x) => idOf(x) !== idOf(s)))}
            >
              <X />
            </IconButton>
          </li>
        ))}
      </S.List>
      <S.Note>
        <ShieldCheck aria-hidden size={16} />
        {t('customViews.share.note')}
      </S.Note>
    </Modal>
  );
}
