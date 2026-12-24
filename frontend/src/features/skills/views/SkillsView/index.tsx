import { useQuery } from '@tanstack/react-query';
import { BookOpen, Code, FileText, FlaskConical, Plus, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../components/ui/Button';
import { EmptyState } from '../../../../components/ui/EmptyState';
import { PageTitle } from '../../../../components/ui/PageTitle';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { agentKeys, fetchAgents } from '../../../../services/api/agents';
import { fetchSkills, skillKeys } from '../../../../services/api/skills';
import { ImportButton } from '../../../agents/components/ImportButton';
import { ViaMcp } from '../../../agents/components/ViaMcp';
import { NewSkillForm } from '../../components/NewSkillForm';
import { SkillCard } from '../../components/SkillCard';
import { skillState, type SkillState } from '../../lib/status';
import * as S from './style';

const STATES: (SkillState | 'all')[] = ['all', 'ok', 'review', 'draft'];
const PARTS = [
  { icon: FileText, path: 'SKILL.md', key: 'skillMd' },
  { icon: Code, path: 'scripts/', key: 'scripts' },
  { icon: BookOpen, path: 'references/', key: 'references' },
  { icon: FlaskConical, path: 'tests/', key: 'tests' },
] as const;

/** /skills: the catalog, filtered by state and project (ui.md, Skills). */
export function SkillsView() {
  const { t } = useTranslation();
  const [state, setState] = useState<SkillState | 'all'>('all');
  const [project, setProject] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const { data: skills, isPending } = useQuery({ queryKey: skillKeys.all, queryFn: fetchSkills });
  const { data: agents = [] } = useQuery({ queryKey: agentKeys.all, queryFn: fetchAgents });

  if (isPending) return <PageSpinner />;
  const all = skills ?? [];
  const count = (s: SkillState) => all.filter((k) => skillState(k) === s).length;
  const projects = [...new Set(all.flatMap((k) => (k.project ? [k.project] : [])))].sort();
  const shown = all.filter(
    (k) => (state === 'all' || skillState(k) === state) && (!project || k.project === project),
  );

  return (
    <S.Page>
      <PageTitle
        title={t('skills.title')}
        subtitle={[
          t('skills.intro'),
          t('skills.count', { count: all.length }),
          t('skills.inUse', { count: count('ok') }),
          t('skills.toApprove', { count: count('review') }),
        ].join(' · ')}
        actions={
          <S.Actions>
            <ImportButton />
            <Button variant="primary" onClick={() => setAdding(true)} disabled={adding}>
              <Plus aria-hidden />
              {t('skills.new.title')}
            </Button>
          </S.Actions>
        }
      />
      {adding && <NewSkillForm onClose={() => setAdding(false)} />}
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
      {all.length === 0 ? (
        <EmptyState plant="pot" title={t('skills.none')} />
      ) : shown.length === 0 ? (
        <EmptyState plant="pot" title={t('skills.noneFiltered')} />
      ) : (
        <S.Grid>
          {shown.map((skill) => (
            <SkillCard key={skill.slug} skill={skill} agents={agents} />
          ))}
        </S.Grid>
      )}
      <S.Note>
        <ShieldCheck aria-hidden size={18} />
        <span>{t('skills.note')}</span>
      </S.Note>
    </S.Page>
  );
}
