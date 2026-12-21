import { RADI_COLOR, sproutSvg, type Pose, type SproutKind } from '../../../components/art/sprout';
import { clamp, Engine, RIG, type Expression, type Frame, type Rig } from './engine';

/** The engine moves in the old 196-unit drawing; the sprout art is 82 units across. */
const UNIT = 82 / 196;

/** One engine frame as a pose of the sprout art: gaze, blink, expression, squash and lean. */
export function framePose(R: Rig, F: Frame): Pose {
  return {
    eyeX: F.eyeX,
    eyeY: F.eyeY,
    open: F.open * (1 + (R.hoverEyes - 1) * F.hover),
    wide: F.wide,
    lid: clamp(Math.max(F.lid, F.blink), 0, 1),
    happy: F.happy,
    wink: F.wink,
    // Thinking lowers one brow in the engine; the sprout art narrows the eyes instead.
    focus: clamp(F.browL / 0.85, 0, 1),
    squash: F.squash,
    stretchX: F.stretchX,
    tilt: F.tilt + F.bodyX * R.lean,
    lift: F.lift * UNIT,
    bodyX: F.bodyX * R.bodyTravel * UNIT,
    bodyY: F.bodyY * R.bodyTravel * 0.6 * UNIT,
    scale: 1 + (R.hoverScale - 1) * F.hover,
    // The sprout trails the body (follow-through) and sways a little while awake.
    sway: -F.bodyX * 9 - F.stretchX * 60 + Math.sin(F.time * 1.6) * 2.5 * (1 - F.sleepy),
    sleepy: F.sleepy,
    time: F.time,
  };
}

/** Radi, or an agent drawn with his rig, as an SVG string for one frame. */
export function renderRadi(R: Rig, F: Frame, id = 'radi'): string {
  const sprout: SproutKind = R.sprout;
  return sproutSvg(
    { color: R.body || RADI_COLOR, sprout, greenLeaves: R.greenLeaves, id },
    framePose(R, F),
  );
}

/** An expression held still, for a figure that doesn't move: no breathing, jumps or sway. */
export function stillPose(expression: Expression): Pose {
  const engine = new Engine(RIG);
  engine.sleepAfter = 0;
  engine.setExpression(expression);
  // Let the expression settle in small steps: one big step makes the springs overshoot.
  let frame = engine.step(1 / 60);
  for (let i = 0; i < 59; i++) frame = engine.step(1 / 60);
  const still = { ...frame, squash: 0, stretchX: 0, lift: 0, bodyX: 0, bodyY: 0, time: 0 };
  return { ...framePose(RIG, still), sway: 0 };
}
