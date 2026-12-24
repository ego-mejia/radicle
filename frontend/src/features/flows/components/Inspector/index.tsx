import type { Definition } from '../../lib/definition';
import type { Selection } from '../FlowBoard';
import { EdgePanel } from './components/EdgePanel';
import { StagePanel } from './components/StagePanel';
import * as S from './style';

export type InspectorProps = {
  definition: Definition;
  readOnly: boolean;
  onChange: (change: (d: Definition) => Definition, typing?: string) => void;
  onSelect: (s: Selection) => void;
  onRemove: (s: Selection) => void;
  onDuplicate: (stage: string) => void;
  onExtend: (from: string, port: string) => void;
};

type Props = InspectorProps & {
  selection: Selection;
  /** What shows when neither is chosen: the flow itself, or what starts it. */
  children: React.ReactNode;
};

/** The side panel: the chosen step or connection, or the flow. */
export function Inspector({ selection, children, ...rest }: Props) {
  const { definition } = rest;
  const stage =
    selection && 'stage' in selection
      ? definition.stages.find((s) => s.key === selection.stage)
      : undefined;
  const edge = selection && 'edge' in selection ? definition.edges[selection.edge] : undefined;
  return (
    <S.Side>
      {stage ? (
        <StagePanel key={stage.key} stage={stage} {...rest} />
      ) : edge && selection && 'edge' in selection ? (
        <EdgePanel key={selection.edge} edge={edge} index={selection.edge} {...rest} />
      ) : (
        children
      )}
    </S.Side>
  );
}
