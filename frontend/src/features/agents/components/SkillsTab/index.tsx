import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '../../../../components/ui/EmptyState';
import { Input } from '../../../../components/ui/Input';
import { Segmented } from '../../../../components/ui/Segmented';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { useMe } from '../../../../hooks/useMe';
import type { Agent } from '../../../../services/api/agents';
import { fetchSkills, skillKeys } from '../../../../services/api/skills';
import { KindFilter } from '../../../skills/components/KindFilter';
import { ASKS, SimilarSkills } from '../../../skills/components/SimilarSkills';
import { useAssignSkill } from '../../../skills/hooks/useAssignSkill';
import type { Kind } from '../../../skills/lib/packs';
import { ViaMcp } from '../ViaMcp';
import { SkillToggle } from './components/SkillToggle';
import * as S from './style';

/** The skills of this instance as cards, to choose which ones the agent loads (RAD-208). */
export function SkillsTab({ agent }: { agent: Agent }) {
  const { t } = useTranslation();
  const admin = useMe().is_instance_admin;
  const { data: skills } = useQuery({ queryKey: skillKeys.all, queryFn: fetchSkills });
  const assign = useAssignSkill();
  const [text, setText] = useState('');
  const [kind, setKind] = useState<Kind | null>(null);
  const [which, setWhich] = useState<'all' | 'loaded'>('all');
  if (!skills) return <PageSpinner />;

  const name = agent.display_name;
  const loaded = skills.filter((s) => s.agents.includes(agent.handle));
  const find = text.trim().toLowerCase();
  const shown = (which === 'loaded' ? loaded : skills).filter(
    (s) =>
      (!kind || s.kind === kind) &&
      `${s.name} ${s.slug} ${s.pack ?? ''} ${s.description}`.toLowerCase().includes(find),
  );
  return (
    <S.Skills>
      <S.Top>
        <p>
          <b>{t('agents.skills.loads', { name, count: loaded.length })}</b>{' '}
          {t(admin ? 'agents.skills.how' : 'agents.skills.onlyAdmins')}
        </p>
        <ViaMcp tools={['assign_skill']} />
      </S.Top>
      <S.Bar>
        <Input
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label={t('skills.filter.search')}
          placeholder={t('skills.filter.search')}
        />
        <Segmented
          label={t('agents.skills.which')}
          value={which}
          onChange={setWhich}
          options={[
            { value: 'all', label: t('skills.filter.all') },
            { value: 'loaded', label: t('agents.skills.loaded', { count: loaded.length }) },
          ]}
        />
        <KindFilter skills={skills} value={kind} onChange={setKind} />
      </S.Bar>
      {shown.length === 0 ? (
        find.length < ASKS && (
          <EmptyState
            plant="pot"
            title={t(skills.length ? 'skills.noneFiltered' : 'skills.none')}
          />
        )
      ) : (
        <S.Grid>
          {shown.map((skill) => (
            <SkillToggle
              key={skill.slug}
              skill={skill}
              agent={name}
              on={skill.agents.includes(agent.handle)}
              disabled={!admin || assign.isPending}
              onChange={(on) => assign.mutate({ slug: skill.slug, handle: agent.handle, on })}
            />
          ))}
        </S.Grid>
      )}
      <SimilarSkills text={text} hide={shown.map((s) => s.slug)} agent={agent} />
      <Link to="/skills" search={{ tab: 'packs' }}>
        {t('agents.skills.more')}
      </Link>
    </S.Skills>
  );
}
