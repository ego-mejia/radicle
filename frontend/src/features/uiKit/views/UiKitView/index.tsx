import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { BlockGroup, BlockType } from '../../../../components/blocks/types';
import { VisualsContext, type VisualsHost } from '../../../../components/blocks/Visuals/host';
import { LoadFailed } from '../../../../components/ui/LoadFailed';
import { PageTitle } from '../../../../components/ui/PageTitle';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { fetchProjects, projectKeys } from '../../../../services/api/projects';
import {
  fetchProjectBlocks,
  fetchViewBlocks,
  viewBlockKeys,
} from '../../../../services/api/viewBlocks';
import { VisualPicture } from '../../../folio/components/VisualGallery/components/VisualPicture';
import { BlockCard } from '../../components/BlockCard';
import { ChatPreview } from '../../components/ChatPreview';
import { ConnectCard } from '../../components/ConnectCard';
import * as S from './style';

/** The visuals of the project as Docs draws them; the kit's own examples keep their icon. */
const DOCS_VISUALS: VisualsHost = {
  draw: ({ id, kind, title, description }) =>
    id.startsWith('example-') ? null : (
      <VisualPicture visual={{ id, kind, description: description ?? title }} />
    ),
};

/** /components: the UI kit an agent draws with in the chat, filled with the data of one of
 * your projects, with a prompt to copy for each block (RAD-202). */
export function UiKitView() {
  const { t, i18n } = useTranslation();
  const lang = i18n.resolvedLanguage ?? 'en';
  const navigate = useNavigate();
  const { p } = useSearch({ strict: false });
  const [group, setGroup] = useState<BlockGroup | 'all'>('all');
  const [open, setOpen] = useState<BlockType | null>(null);
  const projects = useQuery({
    queryKey: projectKeys.list(false),
    queryFn: () => fetchProjects(false),
  });
  const all = projects.data ?? [];
  const project = all.find((x) => x.key === p) ?? all[0];
  const kit = useQuery({
    queryKey: project ? viewBlockKeys.project(project.key, lang) : viewBlockKeys.kit(lang),
    queryFn: () => (project ? fetchProjectBlocks(project.key, lang) : fetchViewBlocks(lang)),
    enabled: projects.isFetched,
    placeholderData: keepPreviousData,
  });

  if (kit.isPending) return <PageSpinner />;
  if (!kit.data) {
    return (
      <LoadFailed
        error={kit.error}
        notFound={t('uiKit.title')}
        onRetry={() => void kit.refetch()}
      />
    );
  }
  const { items, groups } = kit.data;
  const shown = items.filter((b) => group === 'all' || b.group === group);
  const opened = items.find((b) => b.id === open);
  return (
    <VisualsContext.Provider value={DOCS_VISUALS}>
      <PageTitle title={t('uiKit.title')} subtitle={t('uiKit.intro')} />
      <S.Columns>
        <S.Main>
          {all.length > 0 && (
            <S.Row role="group" aria-label={t('uiKit.dataOf')}>
              <span>{t('uiKit.dataOf')}</span>
              {all.map((x) => (
                <S.Chip
                  key={x.key}
                  type="button"
                  title={x.name}
                  aria-pressed={x.key === project?.key}
                  onClick={() => void navigate({ to: '/components', search: { p: x.key } })}
                >
                  {x.key}
                </S.Chip>
              ))}
            </S.Row>
          )}
          <S.Row role="group" aria-label={t('blocks.catalog.groups')}>
            <span>{t('uiKit.show')}</span>
            {(['all', ...groups] as const).map((g) => (
              <S.Chip key={g} type="button" aria-pressed={group === g} onClick={() => setGroup(g)}>
                {t(`blocks.groups.${g}`)}
              </S.Chip>
            ))}
          </S.Row>
          <S.Grid
            aria-label={t('blocks.catalog.label')}
            $busy={kit.isPlaceholderData}
            data-tour="ui-kit.blocks"
          >
            {shown.map((b) => (
              <li key={b.id}>
                <BlockCard entry={b} onOpen={() => setOpen(b.id)} />
              </li>
            ))}
          </S.Grid>
        </S.Main>
        <ConnectCard />
      </S.Columns>
      {opened && <ChatPreview entry={opened} onClose={() => setOpen(null)} />}
    </VisualsContext.Provider>
  );
}
