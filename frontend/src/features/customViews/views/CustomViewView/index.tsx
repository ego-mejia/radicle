import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from '@tanstack/react-router';
import { Copy, Download, FileText, MoreHorizontal, Pencil, Share2, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ViewBuilder } from '../../../../components/blocks/ViewBuilder';
import { Button, IconButton } from '../../../../components/ui/Button';
import { ConfirmDialog } from '../../../../components/ui/ConfirmDialog';
import { LoadFailed } from '../../../../components/ui/LoadFailed';
import { Menu } from '../../../../components/ui/Menu';
import { PageTitle } from '../../../../components/ui/PageTitle';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import { useSuiteApps } from '../../../../hooks/useSuiteApps';
import { useToast } from '../../../../hooks/useToast';
import { bundleUrl } from '../../../../services/api/bundles';
import {
  changeCustomView,
  copyCustomView,
  customViewKeys,
  deleteCustomView,
  type ViewDraft,
} from '../../../../services/api/customViews';
import { AskView } from '../../components/AskView';
import { ShareView } from '../../components/ShareView';
import { ViewDetails } from '../../components/ViewDetails';
import { useDrawnView } from '../../hooks/useDrawnView';
import { docsBlock } from '../../lib/docsBlock';
import * as S from './style';

/** /views/$id: a saved view with today's data. Its owner changes, shares or deletes it;
 * anyone else who may open it can keep a copy (RAD-178). */
export function CustomViewView() {
  const { id } = useParams({ from: '/app/views/$id' });
  return <SavedView key={id} id={id} />;
}

function SavedView({ id }: { id: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const client = useQueryClient();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const apps = useSuiteApps();
  const [dialog, setDialog] = useState<'details' | 'share' | 'delete' | null>(null);
  const shown = useDrawnView(id);
  const refresh = () => {
    void client.invalidateQueries({ queryKey: customViewKeys.list });
    return client.invalidateQueries({ queryKey: ['tickets', 'custom-view', id] });
  };
  const save = useMutation({
    mutationFn: (changes: Partial<ViewDraft>) => changeCustomView(id, changes),
    onSuccess: async (_, changes) => {
      await refresh();
      if (changes.blocks) shown.drop();
      setDialog(null);
      toast(t('customViews.saved'));
    },
  });
  const copy = useMutation({
    mutationFn: () => copyCustomView(id),
    onSuccess: (made) => {
      void client.invalidateQueries({ queryKey: customViewKeys.list });
      void navigate({ to: '/views/$id', params: { id: made.view.id } });
      toast(t('customViews.copied', { name: made.title }));
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  });
  const remove = useMutation({
    mutationFn: () => deleteCustomView(id),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: customViewKeys.list });
      void navigate({ to: '/views' });
      toast(t('customViews.deleted'));
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  });
  const { view, summary } = shown;
  if (!view || !summary) {
    if (!shown.failed) return <PageSpinner />;
    return (
      <LoadFailed error={shown.failed} notFound={t('customViews.notFound')} onRetry={shown.retry} />
    );
  }
  const forDocs = async () => {
    await navigator.clipboard.writeText(docsBlock(summary));
    toast(t('customViews.docsCopied'));
  };
  const mine = summary.mine;
  const error = save.error && dialog !== 'details' ? save.error : shown.error;
  return (
    <S.Page>
      <PageTitle
        title={summary.title}
        subtitle={
          <>
            {summary.description}
            {summary.description && !mine && ' · '}
            {!mine && t('customViews.by', { name: summary.owner.display_name })}
          </>
        }
        actions={
          <S.Actions>
            {mine ? (
              <Button onClick={() => setDialog('share')}>
                <Share2 aria-hidden />
                {t('customViews.share.button')}
              </Button>
            ) : (
              <Button disabled={copy.isPending} onClick={() => copy.mutate()}>
                <Copy aria-hidden />
                {t('customViews.keep')}
              </Button>
            )}
            <Menu
              align="end"
              trigger={
                <IconButton label={t('common.more')}>
                  <MoreHorizontal />
                </IconButton>
              }
              items={[
                ...(mine
                  ? [
                      {
                        key: 'details',
                        label: t('customViews.rename'),
                        icon: <Pencil />,
                        onSelect: () => setDialog('details'),
                      },
                      {
                        key: 'copy',
                        label: t('customViews.copy'),
                        icon: <Copy />,
                        onSelect: () => copy.mutate(),
                      },
                    ]
                  : []),
                ...(apps.includes('folio')
                  ? [
                      {
                        key: 'docs',
                        label: t('customViews.forDocs'),
                        icon: <FileText />,
                        onSelect: () => void forDocs(),
                      },
                    ]
                  : []),
                {
                  key: 'export',
                  label: t('customViews.export'),
                  icon: <Download />,
                  onSelect: () => window.location.assign(bundleUrl('view', id)),
                },
                ...(mine
                  ? [
                      { separator: true as const, key: 'sep' },
                      {
                        key: 'delete',
                        label: t('common.delete'),
                        icon: <Trash2 />,
                        danger: true,
                        onSelect: () => setDialog('delete'),
                      },
                    ]
                  : []),
              ]}
            />
          </S.Actions>
        }
      />
      {mine && <AskView view={summary} />}
      <S.Paper>
        <ViewBuilder
          heading={false}
          view={view}
          busy={shown.busy}
          error={error && errorMessage(error)}
          onRange={shown.setRange}
          onBlocks={mine ? shown.change : undefined}
        >
          {shown.changed && (
            <S.Unsaved role="status">
              <span>{t('customViews.unsaved')}</span>
              <Button size="sm" onClick={shown.drop}>
                {t('customViews.drop')}
              </Button>
              <Button
                size="sm"
                variant="primary"
                disabled={save.isPending}
                onClick={() => save.mutate({ blocks: shown.draft()!.blocks })}
              >
                {t('customViews.save')}
              </Button>
            </S.Unsaved>
          )}
        </ViewBuilder>
      </S.Paper>
      {dialog === 'details' && (
        <ViewDetails
          title={t('customViews.rename')}
          start={{
            title: summary.title,
            description: summary.description,
            range: summary.range,
            query: view.query,
          }}
          busy={save.isPending}
          error={save.error ? errorMessage(save.error) : undefined}
          onSave={save.mutate}
          onClose={() => {
            save.reset();
            setDialog(null);
          }}
        />
      )}
      {dialog === 'share' && <ShareView view={summary} onClose={() => setDialog(null)} />}
      <ConfirmDialog
        open={dialog === 'delete'}
        title={t('customViews.deleteTitle', { name: summary.title })}
        message={t('customViews.deleteHelp')}
        confirmLabel={t('common.delete')}
        onConfirm={() => remove.mutate()}
        onCancel={() => setDialog(null)}
      />
    </S.Page>
  );
}
