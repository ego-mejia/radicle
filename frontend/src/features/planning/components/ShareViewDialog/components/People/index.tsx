import { useQuery } from '@tanstack/react-query';
import { Users, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Avatar } from '../../../../../../components/ui/Avatar';
import { Button, IconButton } from '../../../../../../components/ui/Button';
import { Select } from '../../../../../../components/ui/Input';
import {
  fetchPlanPeople,
  planViewKeys,
  type PlanView,
} from '../../../../../../services/api/planningViews';
import { Row, Text } from '../../style';
import * as S from './style';

type Share = PlanView['shared_with'][number];
type Props = { view: PlanView; busy: boolean; onChange: (shares: Share[]) => void };

const idOf = (s: Pick<Share, 'kind' | 'name'>) => `${s.kind}:${s.name}`;

/** Who sees the view and who may change it, among the people and groups of your projects. */
export function People({ view, busy, onChange }: Props) {
  const { t } = useTranslation();
  const [picked, setPicked] = useState('');
  const known = useQuery({ queryKey: planViewKeys.people, queryFn: fetchPlanPeople });
  const shares = view.shared_with;
  const taken = new Set([...shares.map(idOf), `user:${view.owner.handle}`]);
  const people = (known.data?.people ?? []).map((p): Share => ({
    kind: 'user',
    name: p.handle,
    label: p.display_name,
    can_edit: false,
  }));
  const groups = (known.data?.groups ?? []).map((g): Share => ({
    kind: 'group',
    name: g.name,
    label: g.name,
    can_edit: false,
  }));
  const free = (all: Share[]) => all.filter((s) => !taken.has(idOf(s)));
  const kinds = new Map(known.data?.people.map((p) => [p.handle, p.kind]));
  const option = (s: Share) => (
    <option key={idOf(s)} value={idOf(s)}>
      {s.label}
    </option>
  );
  const add = [...people, ...groups].find((s) => idOf(s) === picked);

  return (
    <section>
      <S.Form
        onSubmit={(e) => {
          e.preventDefault();
          if (add) onChange([...shares, add]);
          setPicked('');
        }}
      >
        <Select
          aria-label={t('planning.share.who')}
          value={picked}
          onChange={(e) => setPicked(e.target.value)}
        >
          <option value="">{t('planning.share.pick')}</option>
          {free(people).length > 0 && (
            <optgroup label={t('planning.share.people')}>{free(people).map(option)}</optgroup>
          )}
          {free(groups).length > 0 && (
            <optgroup label={t('planning.share.groups')}>{free(groups).map(option)}</optgroup>
          )}
        </Select>
        <Button type="submit" disabled={!add || busy}>
          {t('common.add')}
        </Button>
      </S.Form>
      <S.List>
        <li>
          <Avatar handle={view.owner.handle} name={view.owner.display_name} />
          <b>{view.owner.display_name}</b>
          <Text as="span">{t('planning.share.owner')}</Text>
        </li>
        {shares.map((s) => (
          <li key={idOf(s)}>
            {s.kind === 'user' ? (
              <Avatar handle={s.name} name={s.label} kind={kinds.get(s.name)} />
            ) : (
              <S.Group aria-hidden>
                <Users size={13} />
              </S.Group>
            )}
            <b>{s.label}</b>
            {s.kind === 'group' && <Text as="span">{t('planning.share.group')}</Text>}
            <Row>
              <S.Level
                aria-label={t('planning.share.level', { name: s.label })}
                value={s.can_edit ? 'edit' : 'see'}
                disabled={busy}
                onChange={(e) =>
                  onChange(
                    shares.map((x) =>
                      idOf(x) === idOf(s) ? { ...x, can_edit: e.target.value === 'edit' } : x,
                    ),
                  )
                }
              >
                <option value="see">{t('planning.share.canSee')}</option>
                <option value="edit">{t('planning.share.canEdit')}</option>
              </S.Level>
              <IconButton
                label={t('planning.share.remove', { name: s.label })}
                disabled={busy}
                onClick={() => onChange(shares.filter((x) => idOf(x) !== idOf(s)))}
              >
                <X />
              </IconButton>
            </Row>
          </li>
        ))}
      </S.List>
    </section>
  );
}
