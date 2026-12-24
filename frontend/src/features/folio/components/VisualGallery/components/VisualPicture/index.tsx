import { useQuery } from '@tanstack/react-query';
import { assetUrl } from '../../../../../../services/api/folio';
import {
  fetchVisual,
  visualKeys,
  type FoundVisual,
} from '../../../../../../services/api/folioVisuals';
import { Diagram } from '../../../Diagram';
import type { DocNode } from '../../../DocContent/anchors';
import { VisualThumb } from '../../../VisualThumb';

type Props = { visual: Pick<FoundVisual, 'id' | 'kind' | 'description'> & Partial<FoundVisual> };

/** A visual of Docs drawn small. When a list leaves out its source, as with a heavy one, it
 * is asked for on its own. */
export function VisualPicture({ visual }: Props) {
  const whole = useQuery({
    queryKey: visualKeys.one(visual.id),
    queryFn: () => fetchVisual(visual.id),
    enabled: !visual.block,
    staleTime: Infinity, // a visual that changes gets another id
  });
  const block = (visual.block ?? whole.data?.block) as DocNode | null | undefined;
  const asset = block?.attrs?.assetId;
  return (
    <VisualThumb
      kind={visual.kind}
      label={visual.description}
      block={block}
      image={asset ? assetUrl(String(asset)) : null}
      diagram={(source) => <Diagram source={source} />}
    />
  );
}
