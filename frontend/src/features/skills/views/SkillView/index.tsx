import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from '@tanstack/react-router';
import { ChevronRight, Target } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../../../../components/ui/Badge';
import { MarkdownView } from '../../../../components/Markdown/MarkdownView';
import { EmptyState } from '../../../../components/ui/EmptyState';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { isApiError } from '../../../../services/api/client';
import { fetchSkill, fetchSkillVersion, skillKeys } from '../../../../services/api/skills';
import { ViaMcp } from '../../../agents/components/ViaMcp';
import { SkillActions } from '../../components/SkillActions';
import { SkillFiles } from '../../components/SkillFiles';
import { SkillSide } from '../../components/SkillSide';
import { SkillTests } from '../../components/SkillTests';
import { frontmatter } from '../../lib/frontmatter';
import { skillState, STATE_TONE } from '../../lib/status';
import * as S from './style';

/** /skills/$slug: the skill read top to bottom (ui.md, Skills, Ficha option B). */
export function SkillView() {
  const { t } = useTranslation();
  const { slug } = useParams({ from: '/app/skills/$slug' });
  const { data: skill, error } = useQuery({
    queryKey: skillKeys.detail(slug),
    queryFn: () => fetchSkill(slug),
  });
  const number = skill?.latest?.number;
  const { data: version } = useQuery({
    queryKey: skillKeys.version(slug, number ?? 0),
    queryFn: () => fetchSkillVersion(slug, number!),
    enabled: !!number,
  });

  if (isApiError(error, 404)) return <EmptyState plant="pot" title={t('skills.notFound')} />;
  if (!skill || !version) return <PageSpinner />;
  const md = version.files.find((f) => f.path === 'SKILL.md')?.content ?? '';
  const { fields, body } = frontmatter(md);
  const others = version.files.filter((f) => f.path !== 'SKILL.md');
  const state = skillState(skill);

  return (
    <S.Page>
      <S.Crumbs aria-label={t('nav.breadcrumb')}>
        <Link to="/agents">{t('agents.title')}</Link>
        <ChevronRight aria-hidden />
        <Link to="/skills">{t('skills.title')}</Link>
        <ChevronRight aria-hidden />
        <span>{skill.name}</span>
      </S.Crumbs>
      <S.Head>
        <div>
          <h1>
            {skill.name}
            <Badge tone={STATE_TONE[state]}>
              {t(`skills.state.${state}`, { n: skill.approved_version })}
            </Badge>
          </h1>
          <p>
            <code>
              {skill.slug}/ · v{version.number}
            </code>
            {skill.project ? ` · ${skill.project}` : ''} · {skill.description}
          </p>
        </div>
        <SkillActions skill={skill} />
      </S.Head>
      <S.Layout>
        <S.Main>
          <S.When>
            <Target aria-hidden />
            <div>
              <b>{t('skills.when')}</b>
              <p>{fields.description || skill.when_to_use || skill.description}</p>
              <small>{t('skills.whenHint')}</small>
            </div>
          </S.When>
          <section aria-label={t('skills.instructions')}>
            <h2>{t('skills.instructions')}</h2>
            <S.Instructions>
              <MarkdownView readOnly>{body.trim()}</MarkdownView>
            </S.Instructions>
          </section>
          {others.length > 0 && (
            <section aria-label={t('skills.files')}>
              <h2>{t('skills.files')}</h2>
              <SkillFiles files={others} />
            </section>
          )}
          <section aria-label={t('skills.tests.title')}>
            <h2>{t('skills.tests.title')}</h2>
            <SkillTests slug={skill.slug} version={version} />
          </section>
          <ViaMcp tools={[`get_skill ${skill.slug}`, 'update_skill_file']} />
        </S.Main>
        <SkillSide skill={skill} />
      </S.Layout>
    </S.Page>
  );
}
