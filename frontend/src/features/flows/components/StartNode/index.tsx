import { CalendarClock, Check, Github, Hand } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Point } from '../../../../components/canvas/viewport';
import type { FlowCause } from '../../../../services/api/flowRuns';
import type { FlowTrigger } from '../../../../services/api/flowTriggers';
import { causeText, wayOf } from '../../lib/causes';
import * as S from './style';

const ICONS = { manual: Hand, schedule: CalendarClock, github: Github };

type Props = {
  at: Point;
  /** What starts it, or what started this run. */
  cause: FlowCause | FlowTrigger;
  selected: boolean;
  /** It already started: this is a run. */
  passed: boolean;
  /** It didn't start the last time it had to. */
  wrong: boolean;
  onSelect?: () => void;
};

/** Where the flow begins: what starts it, joined to the first step (RAD-197). */
export function StartNode({ at, cause, selected, passed, wrong, onSelect }: Props) {
  const { t } = useTranslation();
  const Icon = ICONS[wayOf(cause.kind)];
  return (
    <S.Start
      type="button"
      style={{ left: at.x, top: at.y }}
      disabled={!onSelect}
      aria-expanded={onSelect ? selected : undefined}
      data-tour="flow.start"
      $selected={selected}
      $passed={passed}
      $wrong={wrong}
      onClick={onSelect}
    >
      <S.Icon $passed={passed} aria-hidden>
        {passed ? <Check /> : <Icon />}
      </S.Icon>
      <span>
        <b>{t('flows.start.title')}</b>
        <small title={causeText(t, cause)}>{causeText(t, cause)}</small>
      </span>
    </S.Start>
  );
}
