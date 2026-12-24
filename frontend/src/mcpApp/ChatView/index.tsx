import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Confirm } from '../../components/blocks/Confirm';
import type { BlockSpec, ComposedView, ViewRange } from '../../components/blocks/spec';
import { ViewBuilder } from '../../components/blocks/ViewBuilder';
import { Button } from '../../components/ui/Button';
import { callTool } from '../useHost';
import * as S from './style';

/** What compose_view and show_view return; a saved view says which one it is. */
export type ChatViewData = Omit<ComposedView, 'description'> & { id?: string; mine?: boolean };
type Props = { start: ChatViewData; lang?: string };

/** A custom view in the chat (RAD-178): week or month, its blocks, and saving it in Radicle
 * after a yes. Every change goes through the same tools the agent has. */
export function ChatView({ start, lang }: Props) {
  const { t } = useTranslation();
  const [view, setView] = useState(start);
  const [changed, setChanged] = useState(false);
  const [asking, setAsking] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setView(start);
    setChanged(false);
  }, [start]);

  const run = async (job: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await job();
    } catch (e) {
      setError((e instanceof Error && e.message) || t('blocks.builder.failed'));
    } finally {
      setBusy(false);
      setAsking(false);
    }
  };
  const { title, query } = view;
  const draw = (range: ViewRange, blocks: BlockSpec[], after?: () => void) =>
    run(async () => {
      const args = { title, blocks, range, query, lang: lang?.startsWith('es') ? 'es' : 'en' };
      const next = await callTool<ChatViewData>('compose_view', args);
      setView({ ...next, id: view.id, mine: view.mine });
      after?.();
    });
  const own = Boolean(view.id && view.mine);
  const save = () =>
    run(async () => {
      const { spec: blocks, range } = view;
      if (own) {
        await callTool('update_view', { view: view.id, blocks });
      } else {
        const made = await callTool<{ id: string }>('save_view', { title, blocks, range, query });
        setView({ ...view, id: made.id, mine: true });
      }
      setChanged(false);
      setDone(t(own ? 'blocks.builder.updated' : 'blocks.builder.saved', { title }));
    });
  const canSave = !own || changed;
  return (
    <ViewBuilder
      view={{ ...view, description: '' }}
      busy={busy}
      error={error}
      onRange={(range) => void draw(range, view.spec)}
      onBlocks={(blocks) =>
        void draw(view.range, blocks, () => {
          setChanged(true);
          setDone(null);
        })
      }
      actions={
        canSave && !asking ? (
          <Button size="sm" variant="primary" disabled={busy} onClick={() => setAsking(true)}>
            {t(own ? 'blocks.builder.update' : 'blocks.builder.save')}
          </Button>
        ) : null
      }
    >
      {asking && (
        <Confirm
          ask={t(own ? 'blocks.builder.updateAsk' : 'blocks.builder.saveAsk', {
            title,
            count: view.spec.length,
          })}
          yes={t('blocks.builder.saveYes')}
          onAnswer={(yes) => (yes ? void save() : setAsking(false))}
        />
      )}
      {done && <S.Done role="status">{done}</S.Done>}
    </ViewBuilder>
  );
}
