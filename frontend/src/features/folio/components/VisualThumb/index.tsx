import { lazy, Suspense, type ReactNode } from 'react';
import { useTheme } from 'styled-components';
import type { ChartData, VisualKind } from '../../../../components/blocks/types';
import { VISUAL_ICONS } from '../../../../components/blocks/icons';
import { useReducedMotion } from '../../../../hooks/useReducedMotion';
import type { DocNode } from '../DocContent/anchors';
import { VisualFrame } from '../VisualFrame';
import { svgPicture } from './svgPicture';
import * as S from './style';

const ChartView = lazy(
  () => import('../../../../components/blocks/ChartBlock/components/ChartView'),
);

export const THUMB_HEIGHT = 104;

type Props = {
  kind: VisualKind;
  /** What it shows, for the ones that need a text. */
  label: string;
  /** The block as its page has it; none when it is too big for a list. */
  block: DocNode | null | undefined;
  /** An uploaded picture's address. */
  image?: string | null;
  /** How to draw Mermaid here: the app has all of it, the chat only a sketch. */
  diagram: (source: string) => ReactNode;
};

/** A small picture of any visual of Docs (RAD-204), for a card: nothing in it moves or takes
 * a click. */
export function VisualThumb({ kind, label, block, image, diagram }: Props) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const Icon = VISUAL_ICONS[kind];
  const a = block?.attrs ?? {};
  const picture = image ?? (block?.type === 'image' && a.src ? String(a.src) : null);
  if (picture) return <img src={picture} alt="" loading="lazy" />;
  switch (block?.type) {
    case 'visual': {
      const code = String(a.code ?? '');
      const svg = svgPicture(code, theme, reducedMotion);
      return svg ? (
        <img src={svg} alt="" loading="lazy" />
      ) : (
        <S.Page>
          <VisualFrame code={code} description={label} thumbnail />
        </S.Page>
      );
    }
    case 'diagram':
      return <>{diagram(String(a.source ?? '')) ?? <Icon aria-hidden />}</>;
    case 'chart': {
      const data = a.data as ChartData | null;
      if (!data || data.length < 2) return <Icon aria-hidden />;
      return (
        <S.Chart aria-hidden>
          <Suspense fallback={null}>
            <ChartView
              kind={(a.kind as 'bar' | undefined) ?? 'bar'}
              data={data}
              stacked={Boolean(a.stacked)}
              mini={THUMB_HEIGHT - 16}
            />
          </Suspense>
        </S.Chart>
      );
    }
    default:
      return <Icon aria-hidden />;
  }
}
