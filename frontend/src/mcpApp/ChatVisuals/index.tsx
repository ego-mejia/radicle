import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { DiagramSketch } from '../../components/blocks/DiagramSketch';
import { parseSketch } from '../../components/blocks/DiagramSketch/parse';
import type { VisualCard } from '../../components/blocks/types';
import { Visuals } from '../../components/blocks/Visuals';
import { VisualsContext } from '../../components/blocks/Visuals/host';
import type { DocNode } from '../../features/folio/components/DocContent/anchors';
import { VisualThumb } from '../../features/folio/components/VisualThumb';
import { callTool, openLink, say, type Allowed } from '../useHost';
import * as S from './style';

/** What get_visual says of one: its block, and an uploaded picture small and inside. */
type Drawn = { block?: DocNode | null; thumbnail?: string };
type Props = { items: VisualCard[]; can: Allowed };

const sketch = (source: string): ReactNode =>
  parseSketch(source) ? <DiagramSketch source={source} /> : null;

/** The visuals a search found, in the chat (RAD-204): each card asks for its own drawing, so
 * the agent's answer stays short, and picking one tells the agent which. */
export function ChatVisuals({ items, can }: Props) {
  const { t } = useTranslation();
  const [drawn, setDrawn] = useState<Record<string, Drawn>>({});
  const [picked, setPicked] = useState<string>();
  const [told, setTold] = useState<string | null>(null);

  useEffect(() => {
    setPicked(undefined);
    setTold(null);
    if (!can.tools) return;
    let gone = false;
    for (const { id } of items) {
      // One that can't be drawn keeps its icon and its words.
      callTool<Drawn>('get_visual', { id, thumbnail: true })
        .then((v) => !gone && setDrawn((all) => ({ ...all, [id]: v })))
        .catch(() => undefined);
    }
    return () => {
      gone = true;
    };
  }, [items, can.tools]);

  const pick = (item: VisualCard | null) => {
    const message = item
      ? t('blocks.visuals.mine', { title: item.title, id: item.id })
      : t('blocks.visuals.noneOf');
    setPicked(item?.id ?? 'none');
    const byHand = () => setTold(t('blocks.visuals.say', { message }));
    if (!can.message) return byHand();
    say(message)
      .then(() =>
        setTold(
          item ? t('blocks.visuals.told', { title: item.title }) : t('blocks.visuals.toldNone'),
        ),
      )
      .catch(byHand);
  };

  return (
    <VisualsContext.Provider
      value={{
        draw: (v) => {
          const of = drawn[v.id];
          return of ? (
            <VisualThumb
              kind={v.kind}
              label={v.description ?? v.title}
              block={of.block}
              image={of.thumbnail}
              diagram={sketch}
            />
          ) : null;
        },
        onPick: pick,
        picked,
        onOpen: can.links ? (url) => void openLink(url).catch(() => undefined) : undefined,
      }}
    >
      <S.Ask>{t('blocks.visuals.found')}</S.Ask>
      <Visuals items={items} />
      <S.Told role="status">{told}</S.Told>
    </VisualsContext.Provider>
  );
}
