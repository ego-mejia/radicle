import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Play, Upload } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../../../../../../components/ui/Badge';
import { Button } from '../../../../../../components/ui/Button';
import { PageTitle } from '../../../../../../components/ui/PageTitle';
import { useErrorMessage } from '../../../../../../hooks/useErrorMessage';
import { useToast } from '../../../../../../hooks/useToast';
import {
  flowKeys,
  publishFlowVersion,
  type FlowDetail,
} from '../../../../../../services/api/flows';
import type { useFlowDraft } from '../../../../hooks/useFlowDraft';
import type { Problem } from '../../../../lib/check';
import type { Definition } from '../../../../lib/definition';
import { TryFlow } from '../../../TryFlow';
import * as S from './style';

type Props = {
  flow: FlowDetail;
  project?: string;
  definition: Definition;
  problems: Problem[];
  draft: ReturnType<typeof useFlowDraft>;
  canEdit: boolean;
  canPublish: boolean;
  /** Shows what is missing in the side panel. */
  onReview: () => void;
};

/** The flow's name, whether it is saved, and what to do with it: try it and publish it. */
export function EditorHead(props: Props) {
  const { flow, project, problems, draft, canEdit, canPublish, onReview } = props;
  const { t } = useTranslation();
  const client = useQueryClient();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const [trying, setTrying] = useState(false);
  const latest = flow.latest;
  const publish = useMutation({
    mutationFn: () => publishFlowVersion(flow.slug, project, latest!.number),
    onSuccess: (version) => {
      void client.invalidateQueries({ queryKey: flowKeys.all });
      toast(t('flows.published', { number: version.number }));
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  });
  const blocked = problems.some((p) => p.blocks);
  const isDraft = latest?.status === 'draft';
  const state = draft.error
    ? 'failed'
    : draft.saving || (draft.dirty && !blocked)
      ? 'saving'
      : draft.dirty
        ? 'waiting'
        : isDraft
          ? 'draft'
          : 'live';
  return (
    <PageTitle
      title={flow.name}
      subtitle={
        <S.State>
          <Badge mono>{flow.project ?? t('flows.template.badge')}</Badge>
          <span role="status">{t(`flows.state.${state}`, { number: latest?.number })}</span>
          {draft.error != null && (
            <>
              <S.Problem>{errorMessage(draft.error)}</S.Problem>
              <Button size="sm" variant="ghost" onClick={draft.retry}>
                {t('common.retry')}
              </Button>
            </>
          )}
          {canEdit && problems.length > 0 && (
            <Button size="sm" variant="ghost" onClick={onReview}>
              {t('flows.check.count', { count: problems.length })}
            </Button>
          )}
        </S.State>
      }
      actions={
        <S.Actions>
          {project && (
            <Button
              disabled={!flow.published_version}
              title={flow.published_version ? undefined : t('flows.try.publishFirst')}
              onClick={() => setTrying(true)}
            >
              <Play aria-hidden />
              {t('flows.try.button')}
            </Button>
          )}
          {canEdit && (
            <Button
              variant="primary"
              disabled={
                !canPublish ||
                !isDraft ||
                draft.dirty ||
                draft.saving ||
                problems.length > 0 ||
                publish.isPending
              }
              title={canPublish ? undefined : t('flows.publishWho')}
              onClick={() => publish.mutate()}
            >
              <Upload aria-hidden />
              {t(isDraft ? 'flows.publish' : 'flows.publishDone', { number: latest?.number })}
            </Button>
          )}
          {trying && project && (
            <TryFlow flow={flow} project={project} onClose={() => setTrying(false)} />
          )}
        </S.Actions>
      }
    />
  );
}
