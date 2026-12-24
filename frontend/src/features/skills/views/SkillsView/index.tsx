import { useQuery } from '@tanstack/react-query';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../components/ui/Button';
import { PageTitle } from '../../../../components/ui/PageTitle';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { Tabs } from '../../../../components/ui/Tabs';
import { fetchSkills, skillKeys } from '../../../../services/api/skills';
import { ImportButton } from '../../../agents/components/ImportButton';
import { NewSkillForm } from '../../components/NewSkillForm';
import { PackDetail } from '../../components/PackDetail';
import { PackGrid } from '../../components/PackGrid';
import { SkillList } from '../../components/SkillList';
import { skillState, type SkillState } from '../../lib/status';
import * as S from './style';

/** /skills: the ones here and the packages to install, each tab with its own link. */
export function SkillsView() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { tab, pack } = useSearch({ strict: false });
  const [adding, setAdding] = useState(false);
  const { data: skills, isPending } = useQuery({ queryKey: skillKeys.all, queryFn: fetchSkills });

  if (isPending) return <PageSpinner />;
  const all = skills ?? [];
  const count = (s: SkillState) => all.filter((k) => skillState(k) === s).length;
  const packs = tab === 'packs';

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
      <Tabs
        label={t('skills.title')}
        tour="skills"
        value={packs ? 'packs' : 'mine'}
        tabs={[
          { id: 'mine', label: t('skills.tabs.mine'), count: all.length },
          { id: 'packs', label: t('skills.tabs.packs') },
        ]}
        onChange={(id) =>
          void navigate({ to: '/skills', search: id === 'packs' ? { tab: 'packs' } : {} })
        }
      />
      {!packs ? <SkillList skills={all} /> : pack ? <PackDetail id={pack} /> : <PackGrid />}
    </S.Page>
  );
}
