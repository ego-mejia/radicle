import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ViewBuilder } from '../../../../components/blocks/ViewBuilder';
import { Button } from '../../../../components/ui/Button';
import { LoadFailed } from '../../../../components/ui/LoadFailed';
import { PageTitle } from '../../../../components/ui/PageTitle';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import { useToast } from '../../../../hooks/useToast';
import {
  customViewKeys,
  saveCustomView,
  type ViewDraft,
} from '../../../../services/api/customViews';
import { ViewDetails } from '../../components/ViewDetails';
import { useDrawnView } from '../../hooks/useDrawnView';
import { starter } from '../../lib/starter';
import { Page, Paper } from '../CustomViewView/style';

/** /views/new: starts from a progress view with your own data; you change its blocks and
 * save it with a name. */
export function NewViewView() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const client = useQueryClient();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const [start] = useState(() =>
    starter(t('customViews.starter.title'), t('customViews.starter.late')),
  );
  const [saving, setSaving] = useState(false);
  const shown = useDrawnView(null, start);
  const save = useMutation({
    mutationFn: (draft: ViewDraft) => saveCustomView(draft),
    onSuccess: (made) => {
      void client.invalidateQueries({ queryKey: customViewKeys.list });
      void navigate({ to: '/views/$id', params: { id: made.view.id }, replace: true });
      toast(t('customViews.saved'));
    },
  });
  if (!shown.view) {
    if (!shown.error) return <PageSpinner />;
    return (
      <LoadFailed
        error={shown.error}
        notFound={t('customViews.notFound')}
        onRetry={() => window.location.reload()}
      />
    );
  }
  const draft = shown.draft()!;
  return (
    <Page>
      <PageTitle
        title={t('customViews.new')}
        subtitle={t('customViews.newHelp')}
        actions={
          <Button variant="primary" onClick={() => setSaving(true)}>
            {t('customViews.saveNew')}
          </Button>
        }
      />
      <Paper>
        <ViewBuilder
          view={shown.view}
          busy={shown.busy}
          error={shown.error && errorMessage(shown.error)}
          onRange={shown.setRange}
          onBlocks={shown.change}
        />
      </Paper>
      {saving && (
        <ViewDetails
          title={t('customViews.saveNew')}
          start={draft}
          busy={save.isPending}
          error={save.error ? errorMessage(save.error) : undefined}
          onSave={(details) => save.mutate({ ...details, blocks: draft.blocks })}
          onClose={() => {
            save.reset();
            setSaving(false);
          }}
        />
      )}
    </Page>
  );
}
