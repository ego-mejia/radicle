import type { ReactNode } from 'react';
import { AgentFigure } from '../../../agents/components/AgentFigure';
import * as S from './style';

/** A window of the app, with its corner at x, y. */
const Win = ({ x, y, w, h }: { x: number; y: number; w: number; h: number }) => (
  <rect className="win" x={x} y={y} width={w} height={h} rx="8" />
);
/** A line of text; `k` says its tone. */
const Line = ({ x, y, w, k = 'soft' }: { x: number; y: number; w: number; k?: string }) => (
  <rect className={k} x={x} y={y} width={w} height="6" rx="3" />
);
const Check = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`}>
    <rect className="lime" width="12" height="12" rx="3.5" />
    <path className="tick" d="M3 6.2l2.2 2.2L9 4.2" />
  </g>
);

const SCENES: Record<string, ReactNode> = {
  projects: (
    <>
      <Win x={52} y={22} w={136} h={72} />
      <rect className="lime" x={64} y={34} width="34" height="34" rx="9" />
      <text x="81" y="56">
        PA
      </text>
      <Line x={108} y={37} w={62} k="ink" />
      <Line x={108} y={50} w={44} />
      <Line x={64} y={78} w={28} k="blue" />
      <Line x={98} y={78} w={36} k="violet" />
      <Line x={140} y={78} w={22} k="amber" />
    </>
  ),
  tickets: (
    <>
      <Win x={56} y={14} w={128} h={86} />
      <Line x={68} y={26} w={26} k="blue" />
      <Line x={68} y={39} w={92} k="ink" />
      <Check x={68} y={54} />
      <Line x={86} y={57} w={70} />
      <Check x={68} y={72} />
      <Line x={86} y={75} w={54} />
      <circle className="violet" cx="166" cy="29" r="8" />
    </>
  ),
  board: (
    <>
      {[40, 95, 150].map((x) => (
        <rect key={x} className="col" x={x} y="14" width="49" height="84" rx="8" />
      ))}
      <Win x={45} y={20} w={39} h={20} />
      <Win x={45} y={45} w={39} h={20} />
      <Win x={155} y={20} w={39} h={20} />
      <path className="dash" d="M66 78C84 92 100 88 112 74" />
      <g transform="rotate(-7 120 60)">
        <rect className="card" x="98" y="48" width="44" height="24" rx="6" />
        <Line x={104} y={57} w={26} k="ink" />
      </g>
    </>
  ),
  planning: (
    <>
      <Win x={36} y={16} w={168} h={80} />
      <path className="grid" d="M78 16v80M120 16v80M162 16v80" />
      <rect className="blue" x="46" y="28" width="52" height="10" rx="5" />
      <rect className="lime" x="84" y="46" width="66" height="10" rx="5" />
      <rect className="violet" x="128" y="64" width="62" height="10" rx="5" />
      <path className="flow" d="M98 33h12v13M150 51h10v13" />
      <path className="now" d="M134 16v80" />
    </>
  ),
  notebook: (
    <>
      <rect className="win" x="66" y="12" width="108" height="88" rx="8" />
      {[26, 44, 62, 80].map((y) => (
        <circle key={y} className="ring" cx="66" cy={y} r="4" />
      ))}
      <Check x={80} y={24} />
      <Line x={98} y={27} w={56} />
      <Check x={80} y={46} />
      <Line x={98} y={49} w={42} />
      <rect className="box" x="80.75" y="68.75" width="10.5" height="10.5" rx="3" />
      <Line x={98} y={71} w={60} k="ink" />
    </>
  ),
  docs: (
    <>
      <rect className="col" x="88" y="10" width="86" height="88" rx="8" />
      <Win x={66} y={16} w={92} h={88} />
      <Line x={76} y={27} w={54} k="ink" />
      <Line x={76} y={39} w={70} />
      <Line x={76} y={49} w={62} />
      <rect className="tint" x="76" y="62" width="72" height="32" rx="5" />
      <path className="bars" d="M88 88V78M100 88V72M112 88V80M124 88V68M136 88V74" />
    </>
  ),
  connect: (
    <>
      <Win x={36} y={24} w={72} h={64} />
      <rect className="blue" x="46" y="34" width="38" height="12" rx="6" />
      <rect className="col" x="60" y="52" width="38" height="12" rx="6" />
      <rect className="col" x="60" y="69" width="26" height="9" rx="4.5" />
      <path className="flow" d="M112 56h32" />
      <circle className="lime" cx="120" cy="56" r="4" />
      <circle className="lime" cx="134" cy="56" r="4" />
      <rect className="lime" x="150" y="32" width="48" height="48" rx="13" />
      <path
        className="leaf"
        d="M174 70V54M174 56c-9 0-13-5-13-11 8 0 13 4 13 11zM174 52c0-6 4-10 12-10 0 6-4 10-12 10z"
      />
    </>
  ),
  approvals: (
    <>
      <Win x={42} y={16} w={118} h={80} />
      <Line x={54} y={28} w={56} k="ink" />
      <rect className="less" x="50" y="42" width="102" height="14" rx="4" />
      <Line x={58} y={46} w={62} k="red" />
      <rect className="more" x="50" y="60" width="102" height="14" rx="4" />
      <Line x={58} y={64} w={78} k="green" />
      <circle className="lime" cx="172" cy="72" r="20" />
      <path className="tick big" d="M163 72.5l6.4 6.4L181.5 66" />
    </>
  ),
  skills: (
    <>
      <rect className="col" x="76" y="12" width="104" height="60" rx="8" />
      <rect className="col" x="66" y="22" width="112" height="64" rx="8" />
      <Win x={54} y={34} w={124} h={64} />
      <text className="mono" x="66" y="54">
        SKILL.md
      </text>
      <Line x={66} y={64} w={72} />
      <Line x={66} y={76} w={50} />
      <rect className="lime" x="142" y="44" width="26" height="14" rx="7" />
      <circle className="knob" cx="161" cy="51" r="5" />
    </>
  ),
  flows: (
    <>
      <path className="flow" d="M76 56h22M142 48c14 0 12-18 26-18M142 62c14 0 12 20 26 20" />
      <rect className="lime" x="34" y="42" width="42" height="28" rx="8" />
      <path className="tick big" d="M48 56.5l5 5L63 51" />
      <Win x={98} y={42} w={44} h={28} />
      <Line x={107} y={53} w={26} k="ink" />
      <Win x={168} y={16} w={40} h={26} />
      <Line x={176} y={26} w={24} />
      <Win x={168} y={70} w={40} h={26} />
      <Line x={176} y={80} w={24} />
    </>
  ),
  'ui-kit': (
    <>
      <Win x={36} y={18} w={78} h={76} />
      <path className="bars" d="M50 82V60M64 82V44M78 82V66M92 82V34" />
      <Win x={122} y={18} w={82} h={34} />
      <path className="line" d="M130 42l16-10 14 6 16-13 18 8" />
      <Win x={122} y={60} w={82} h={34} />
      <circle className="ringed" cx="140" cy="77" r="9" />
      <circle className="ringed part" cx="140" cy="77" r="9" />
      <Line x={158} y={69} w={36} k="ink" />
      <Line x={158} y={80} w={26} />
    </>
  ),
  views: (
    <>
      <Win x={42} y={14} w={156} h={84} />
      <Line x={54} y={26} w={48} k="ink" />
      <rect className="col" x="138" y="22" width="50" height="14" rx="7" />
      <rect className="lime" x="140" y="24" width="23" height="10" rx="5" />
      {[54, 100, 146].map((x) => (
        <rect key={x} className="tint" x={x} y="44" width="40" height="18" rx="5" />
      ))}
      <rect className="blue" x="54" y="70" width="98" height="6" rx="3" />
      <rect className="violet" x="54" y="82" width="64" height="6" rx="3" />
    </>
  ),
  github: (
    <>
      <path className="flow" d="M40 76h92M62 76c12 0 10-34 24-34h24c12 0 12 34 24 34" />
      <circle className="dot" cx="46" cy="76" r="6" />
      <circle className="dot" cx="88" cy="42" r="6" />
      <circle className="dot" cx="108" cy="42" r="6" />
      <circle className="lime" cx="132" cy="76" r="8" />
      <Win x={152} y={56} w={56} h={40} />
      <Line x={160} y={66} w={20} k="blue" />
      <Line x={160} y={79} w={38} k="ink" />
    </>
  ),
  // Not a feature: the tours people make (RAD-211).
  tour: (
    <>
      <path className="dash" d="M44 80C64 80 62 34 92 34s26 44 56 44 24-38 44-40" />
      {[
        [44, 80, 'blue'],
        [92, 34, 'violet'],
        [148, 78, 'amber'],
      ].map(([x, y, tone]) => (
        <g key={tone}>
          <circle className="stop" cx={x} cy={y} r="13" />
          <circle className={String(tone)} cx={x} cy={y} r="9" />
        </g>
      ))}
      <rect className="card" x="168" y="22" width="44" height="26" rx="7" />
      <path className="hand" d="M190 38v18l4.6-4.2 3.6 8 3-1.4-3.5-7.6h6z" />
    </>
  ),
  people: (
    <>
      <circle className="blue" cx="84" cy="44" r="17" />
      <circle className="violet" cx="112" cy="44" r="17" />
      <circle className="amber" cx="140" cy="44" r="17" />
      <circle className="box" cx="168" cy="44" r="16" />
      <path className="plus" d="M168 37v14M161 44h14" />
      <Win x={66} y={72} w={118} h={24} />
      <Line x={76} y={81} w={66} />
      <rect className="lime" x="152" y="77" width="26" height="14" rx="7" />
    </>
  ),
};
const TINTS = ['accent', 'info', 'violet', 'warning'] as const;

/** A small drawing of what a feature looks like, on a soft color. */
export function FeatureArt({ feature, index }: { feature: string; index: number }) {
  return (
    <S.Stage $tint={TINTS[index % TINTS.length] ?? 'accent'} aria-hidden>
      {feature === 'agents' ? (
        <S.Team>
          <AgentFigure color="#F59E0B" sprout="bolt" size={50} />
          <AgentFigure color="#7C6CF6" sprout="magnifier" size={64} />
          <AgentFigure color="#38BDF8" sprout="pixels" size={50} />
        </S.Team>
      ) : (
        <S.Drawing viewBox="0 0 240 112">{SCENES[feature]}</S.Drawing>
      )}
    </S.Stage>
  );
}
