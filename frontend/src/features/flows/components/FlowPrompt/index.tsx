import { useQuery } from '@tanstack/react-query';
import { Copy } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../components/ui/Button';
import { FormError } from '../../../../components/ui/Field';
import { Modal } from '../../../../components/ui/Modal';
import { useDebounced } from '../../../../hooks/useDebounced';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import { useToast } from '../../../../hooks/useToast';
import { asTicketKey } from '../../../../lib/format';
import { fetchFlowPrompt, flowKeys, type Flow } from '../../../../services/api/flows';
import { TicketField } from '../TicketField';
import * as S from './style';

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
  const toast = useToast();
  const errorMessage = useErrorMessage();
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
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(prompt.data!);
      toast(t('flows.prompt.copied'));
      onClose();
    } catch {
      toast(t('blocks.ask.notCopied'), 'error');
    }
  };
  return (
    <Modal
      open
      onOpenChange={(open) => !open && onClose()}
      title={t('flows.prompt.title', { name: flow.name })}
      width={640}
      footer={
        <>
          <Button onClick={onClose}>{t('common.close')}</Button>
          <Button variant="primary" disabled={!prompt.data} onClick={() => void copy()}>
            <Copy aria-hidden />
            {t('common.copy')}
          </Button>
        </>
      }
    >
      <S.Box>
        <p>{t('flows.prompt.help')}</p>
        {!ticket && <TicketField project={project} value={text} onChange={setText} />}
        {prompt.data && (
          <pre tabIndex={0} aria-label={t('flows.prompt.text')}>
            {prompt.data}
          </pre>
        )}
        <FormError>{prompt.error && errorMessage(prompt.error)}</FormError>
      </S.Box>
    </Modal>
  );
}
