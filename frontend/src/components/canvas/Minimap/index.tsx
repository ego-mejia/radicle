import { bounds, type Rect, type Viewport } from '../viewport';
import * as S from './style';

const W = 156;
const H = 96;

type Props = {
  rects: (Rect & { id: string; active?: boolean })[];
  view: Viewport;
  size: { w: number; h: number };
  onMove: (view: Viewport) => void;
};

/** Everything in small, with what shows now. Click or drag to go somewhere else. It repeats
 * what the board already says, so screen readers skip it. */
export function Minimap({ rects, view, size, onMove }: Props) {
  const shown: Rect = {
    x: -view.x / view.zoom,
    y: -view.y / view.zoom,
    w: size.w / view.zoom,
    h: size.h / view.zoom,
  };
  const all = bounds([...rects, shown]);
  if (!rects.length || !all || !size.w) return null;
  const scale = Math.min(W / all.w, H / all.h);
  const left = (W - all.w * scale) / 2;
  const top = (H - all.h * scale) / 2;
  const box = (r: Rect) => ({
    x: left + (r.x - all.x) * scale,
    y: top + (r.y - all.y) * scale,
    width: r.w * scale,
    height: r.h * scale,
  });
  const go = (e: React.PointerEvent<SVGSVGElement>) => {
    const at = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - at.left - left) / scale + all.x;
    const y = (e.clientY - at.top - top) / scale + all.y;
    onMove({ ...view, x: size.w / 2 - x * view.zoom, y: size.h / 2 - y * view.zoom });
  };
  return (
    <S.Map
      width={W}
      height={H}
      aria-hidden
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture?.(e.pointerId);
        go(e);
      }}
      onPointerMove={(e) => e.buttons === 1 && go(e)}
    >
      {rects.map((r) => (
        <S.Item key={r.id} {...box(r)} rx={2} $active={Boolean(r.active)} />
      ))}
      <S.Shown {...box(shown)} rx={3} />
    </S.Map>
  );
}
