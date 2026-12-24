import { useQuery } from '@tanstack/react-query';
import { BookOpen, Code, FileText, FlaskConical, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '../../../../components/ui/EmptyState';
import { Input } from '../../../../components/ui/Input';
import { agentKeys, fetchAgents } from '../../../../services/api/agents';
import type { Skill } from '../../../../services/api/skills';
import { Grid, Note } from '../../../agents/views/AgentsView/style';
import { ViaMcp } from '../../../agents/components/ViaMcp';
import { skillState, type SkillState } from '../../lib/status';
import { ASKS, SimilarSkills } from '../SimilarSkills';
import { SkillCard } from '../SkillCard';
import * as S from './style';

const STATES: (SkillState | 'all')[] = ['all', 'ok', 'review', 'draft', 'off'];
const PARTS = [
  { icon: FileText, path: 'SKILL.md', key: 'skillMd' },
  { icon: Code, path: 'scripts/', key: 'scripts' },
  { icon: BookOpen, path: 'references/', key: 'references' },
  { icon: FlaskConical, path: 'tests/', key: 'tests' },
] as const;

/** The skills of this instance, filtered by state and project (ui.md, Skills). */
export function SkillList({ skills }: { skills: Skill[] }) {
  const { t } = useTranslation();
  const [state, setState] = useState<SkillState | 'all'>('all');
  const [project, setProject] = useState<string | null>(null);
  const [text, setText] = useState('');
  const { data: agents = [] } = useQuery({ queryKey: agentKeys.all, queryFn: fetchAgents });
  const projects = [...new Set(skills.flatMap((k) => (k.project ? [k.project] : [])))].sort();
  const find = text.trim().toLowerCase();
  const asking = find.length >= ASKS;
  const shown = skills.filter(
    (k) =>
      (state === 'all' || skillState(k) === state) &&
      (!project || k.project === project) &&
      `${k.name} ${k.slug} ${k.pack ?? ''} ${k.description}`.toLowerCase().includes(find),
  );

  return (
    <>
      <S.Parts aria-label={t('skills.parts.title')}>
        {PARTS.map(({ icon: Icon, path, key }) => (
          <li key={key}>
            <Icon aria-hidden />
            <b>{path}</b>
            <small>{t(`skills.parts.${key}`)}</small>
          </li>
        ))}
      </S.Parts>
      <S.Toolbar>
        <Input
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label={t('skills.filter.search')}
          placeholder={t('skills.filter.search')}
        />
        <S.Group role="group" aria-label={t('skills.filter.state')}>
          {STATES.map((s) => (
            <button key={s} type="button" aria-pressed={state === s} onClick={() => setState(s)}>
              {s === 'all' ? t('skills.filter.all') : t(`skills.filter.${s}`)}
            </button>
          ))}
        </S.Group>
        {projects.length > 0 && (
          <S.Group role="group" aria-label={t('skills.filter.project')}>
            <button type="button" aria-pressed={!project} onClick={() => setProject(null)}>
              {t('skills.filter.anyProject')}
            </button>
            {projects.map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={project === p}
                onClick={() => setProject(p)}
              >
                {p}
              </button>
            ))}
          </S.Group>
        )}
        <ViaMcp tools={['list_skills']} />
      </S.Toolbar>
      {shown.length === 0 ? (
        !asking && (
          <EmptyState
            plant="pot"
            title={t(skills.length ? 'skills.noneFiltered' : 'skills.none')}
          />
        )
      ) : (
        <Grid>
          {shown.map((skill) => (
            <SkillCard key={skill.slug} skill={skill} agents={agents} />
          ))}
        </Grid>
      )}
      <SimilarSkills text={text} hide={shown.map((k) => k.slug)} />
      <Note>
        <ShieldCheck aria-hidden size={18} />
        <span>{t('skills.note')}</span>
      </Note>
    </>
  );
}
