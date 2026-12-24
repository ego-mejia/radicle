import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PromptDialog } from '../../../../components/blocks/PromptDialog';
import { useDebounced } from '../../../../hooks/useDebounced';
import { asTicketKey } from '../../../../lib/format';
import { fetchFlowPrompt, flowKeys, type Flow } from '../../../../services/api/flows';
import { TicketField } from '../TicketField';

type Props = {
  flow: Pick<Flow, 'slug' | 'name'>;
  project?: string;
  /** Already chosen, when its run is on screen. */
  ticket?: string;
  onClose: () => void;
};

/** The flow with a ticket in it, to paste in your own Claude, Codex or agent (RAD-201). */
export function FlowPrompt({ flow, project, ticket, onClose }: Props) {
  const { t, i18n } = useTranslation();
  const [text, setText] = useState(ticket ?? '');
  // While it is being typed, WEB-1 is also a ticket on the way to WEB-12.
  const key = asTicketKey(useDebounced(text, 350));
  const prompt = useQuery({
    queryKey: flowKeys.prompt(flow.slug, key ?? '', i18n.language),
    queryFn: () => fetchFlowPrompt(flow.slug, key!, i18n.language),
    enabled: Boolean(key),
    // It says something else once the ticket runs the flow.
    staleTime: 0,
    retry: false,
  });
  return (
    <PromptDialog
      title={t('flows.prompt.title', { name: flow.name })}
      help={t('flows.prompt.help')}
      copied={t('flows.prompt.copied')}
      prompt={prompt.data}
      error={prompt.error}
      onClose={onClose}
    >
      {!ticket && <TicketField project={project} value={text} onChange={setText} />}
    </PromptDialog>
  );
}
