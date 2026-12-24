import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMe } from '../../../../hooks/useMe';
import { agentKeys, fetchAgents } from '../../../../services/api/agents';
import type { SkillPackDetail } from '../../../../services/api/skillPacks';
import { AgentFigure } from '../../../agents/components/AgentFigure';
import { Switch } from '../../../agents/components/TasksTab/style';
import { Agent, Agents } from '../../../flows/components/NodeFields/style';
import { usePackActions } from '../../hooks/usePackActions';
import type { Kind } from '../../lib/packs';
import { KindFilter } from '../KindFilter';
import { KindIcon } from '../KindIcon';
import { RiskNote } from '../RiskNote';
import * as S from './style';

/** The skills of an installed package: which ones are on and which agents load each one. */
export function PackSkills({ pack }: { pack: SkillPackDetail }) {
  const { t } = useTranslation();
  const admin = useMe().is_instance_admin;
  const { allow, assign } = usePackActions(pack);
  const [kind, setKind] = useState<Kind | null>(null);
  const { data: agents = [] } = useQuery({ queryKey: agentKeys.all, queryFn: fetchAgents });
  const rows = pack.here.map((skill) => ({
    skill,
    // One the package got after the review isn't in the catalog.
    known: pack.skills.find((s) => s.slug === skill.pack_slug) ?? {
      slug: skill.pack_slug,
      kind: skill.kind ?? 'code',
      files: 0,
      risk: 'low',
      found: [],
    },
  }));

  return (
    <>
      <S.Bar>
        <KindFilter skills={rows.map((r) => r.known)} value={kind} onChange={setKind} />
        <small>{t(admin ? 'skills.packs.how' : 'skills.packs.whoLoads')}</small>
      </S.Bar>
      <S.Rows>
        {rows
          .filter((r) => !kind || r.known.kind === kind)
          .map(({ skill, known }) => (
            <S.Row key={skill.slug} $off={!skill.allowed}>
              <Switch
                aria-label={t('skills.packs.allow', { name: skill.slug })}
                checked={skill.allowed}
                disabled={!admin || allow.isPending}
                onChange={(e) => allow.mutate({ slug: skill.slug, on: e.target.checked })}
              />
              <KindIcon kind={known.kind} />
              <S.What>
                <span>
                  <Link to="/skills/$slug" params={{ slug: skill.slug }}>
                    {skill.slug}
                  </Link>
                  {skill.latest?.status === 'in_review' && (
                    <Link to="/approvals">{t('skills.state.review')}</Link>
                  )}
                </span>
                <p title={skill.description}>{skill.description}</p>
                <RiskNote skill={known} />
              </S.What>
              <Agents role="group" aria-label={t('skills.packs.whoLoadsIt', { name: skill.slug })}>
                {agents.map((a) => {
                  const on = skill.agents.includes(a.handle);
                  return (
                    <Agent
                      key={a.handle}
                      type="button"
                      title={a.display_name}
                      aria-label={a.display_name}
                      aria-pressed={on}
                      disabled={!admin || !skill.allowed}
                      onClick={() => assign.mutate({ slug: skill.slug, handle: a.handle, on: !on })}
                    >
                      <AgentFigure color={a.color} sprout={a.sprout} role={a.role} size={28} />
                    </Agent>
                  );
                })}
              </Agents>
            </S.Row>
          ))}
      </S.Rows>
    </>
  );
}
