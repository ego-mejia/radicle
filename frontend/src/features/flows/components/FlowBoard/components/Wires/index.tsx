import { Repeat2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { curve, middle, type Point } from '../../../../../../components/canvas/viewport';
import { stageOf, type Definition } from '../../../../lib/definition';
import { wayIn, wayOut } from '../../../../lib/layout';
import * as S from './style';

type Props = {
  definition: Definition;
  selected: number | null;
  /** The connection being drawn, up to the pointer or the node it would join. */
  drawing: { from: string; port: string; to: Point; over: string | null } | null;
  /** The connections a run went through, as `from>to`. */
  passed?: Set<string>;
  onSelect: (edge: number) => void;
  onRemove: (edge: number) => void;
};

/** The connections, under the nodes. Each has a label with its condition and its limit. */
export function Wires(props: Props) {
  const { definition, selected, drawing, passed, onSelect, onRemove } = props;
  const { t } = useTranslation();
  const lines = definition.edges.flatMap((edge, index) => {
    const from = stageOf(definition, edge.from);
    const to = stageOf(definition, edge.to);
    if (!from || !to) return [];
    const a = wayOut(from, edge.port);
    const b = wayIn(to);
    // The way out already shows its name on the node.
    const named = from.ports.out.length > 1 && edge.when === edge.port;
    return [{ edge, index, from, to, path: curve(a, b), at: middle(a, b), named }];
  });
  const start = drawing && stageOf(definition, drawing.from);
  const over = drawing?.over ? stageOf(definition, drawing.over) : undefined;
  return (
    <>
      <S.Lines aria-hidden>
        <defs>
          <S.Arrow id="flow-arrow" viewBox="0 0 8 8" refX="7" refY="4" orient="auto">
            <path d="M0 0.5 L7 4 L0 7.5 Z" />
          </S.Arrow>
        </defs>
        {lines.map(({ edge, index, path }) => (
          <S.Line
            key={index}
            $selected={index === selected}
            $loop={Boolean(edge.max_loops)}
            $passed={passed?.has(`${edge.from}>${edge.to}`) ?? false}
          >
            <path className="hit" d={path} onPointerDown={() => onSelect(index)} />
            <path className="line" d={path} />
          </S.Line>
        ))}
        {start && (
          <S.Draft d={curve(wayOut(start, drawing!.port), over ? wayIn(over) : drawing!.to)} />
        )}
      </S.Lines>
      {lines.map(({ edge, index, from, to, at, named }) => (
        <S.Label
          key={index}
          type="button"
          style={{ left: at.x, top: at.y }}
          aria-label={t('flows.edge.label', { from: from.name, to: to.name })}
          aria-pressed={index === selected}
          $bare={named || !edge.when}
          onClick={() => onSelect(index)}
          onKeyDown={(e) => {
            if (e.key !== 'Delete' && e.key !== 'Backspace') return;
            e.preventDefault();
            onRemove(index);
          }}
        >
          {!named && edge.when}
          {edge.max_loops && (
            <span title={t('flows.edge.loops', { count: edge.max_loops })}>
              <Repeat2 aria-hidden />
              {edge.max_loops}
            </span>
          )}
        </S.Label>
      ))}
    </>
  );
}
