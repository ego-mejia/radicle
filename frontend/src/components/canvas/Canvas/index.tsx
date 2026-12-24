import { Maximize, Minus, Plus } from 'lucide-react';
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { IconButton } from '../../ui/Button';
import { Minimap } from '../Minimap';
import { fit, reveal, toWorld, zoomAt, type Point, type Rect, type Viewport } from '../viewport';
import * as S from './style';

export type CanvasHandle = {
  /** The world point under a pointer event. */
  at: (event: { clientX: number; clientY: number }) => Point;
  /** Moves the board, if it has to, until all of it shows. */
  show: (rect: Rect) => void;
};

/** Below this, what a node says is hard to read: a big board opens at its start instead. */
const READABLE = 0.75;
/** The room that tools leave free over the board's edges. */
const EDGE = { x: 32, top: 84, bottom: 76 };
/** On a phone the tools take two rows. */
const NARROW = { x: 16, top: 124, bottom: 76 };
const edgeOf = (width: number) => (width < 560 ? NARROW : EDGE);

type Props = {
  label: string;
  /** What is drawn, for "see everything" and the minimap; the first one is where it begins. */
  rects: (Rect & { id: string; active?: boolean })[];
  children: (zoom: number) => React.ReactNode;
  onBackground?: () => void;
  onDrop?: (event: React.DragEvent, at: Point) => void;
};

/** A board you move and zoom, like a map: drag the background or scroll to move, pinch or
 * scroll with ⌘ to zoom. What it holds is placed in world coordinates. */
export const Canvas = forwardRef<CanvasHandle, Props>(function Canvas(
  { label, rects, children, onBackground, onDrop },
  ref,
) {
  const { t } = useTranslation();
  const box = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<Viewport>({ x: 48, y: 48, zoom: 1 });
  const [size, setSize] = useState({ w: 0, h: 0 });
  const drag = useRef<{ from: Point; view: Viewport; moved: boolean } | null>(null);
  const local = useCallback((e: { clientX: number; clientY: number }): Point => {
    const r = box.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }, []);
  const seeAll = () => setView(fit(rects, size));
  const opened = useRef(false);
  /** What was asked to show before the board knew its size. */
  const first = useRef<Rect | null>(null);

  useImperativeHandle(ref, () => ({
    at: (e) => toWorld(view, local(e)),
    show: (rect) => {
      if (opened.current) setView((v) => reveal(v, rect, size, edgeOf(size.w)));
      else first.current = rect;
    },
  }));

  // Measured before the first paint, so it opens already fitted.
  useLayoutEffect(() => {
    const el = box.current!;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    if (opened.current || !size.w || !rects.length) return;
    opened.current = true;
    const all = fit(rects, size, READABLE);
    setView(reveal(all, first.current ?? rects[0]!, size, edgeOf(size.w)));
  }, [rects, size]);

  // React listens to the wheel passively, and this one has to stop the page from scrolling.
  useEffect(() => {
    const el = box.current!;
    const onWheel = (e: WheelEvent) => {
      // A field or a list inside scrolls by itself.
      const inner = (e.target as HTMLElement).closest<HTMLElement>('textarea, [data-scroll]');
      if (inner && inner.scrollHeight > inner.clientHeight && !e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const point = local(e);
      setView((v) =>
        e.ctrlKey || e.metaKey
          ? zoomAt(v, point, v.zoom * Math.exp(-e.deltaY * 0.01))
          : { ...v, x: v.x - e.deltaX, y: v.y - e.deltaY },
      );
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [local]);

  const step = (by: number) =>
    setView((v) => zoomAt(v, { x: size.w / 2, y: size.h / 2 }, v.zoom + by));

  return (
    <S.Box
      ref={box}
      role="group"
      aria-label={label}
      $view={view}
      onPointerDown={(e) => {
        if (e.button > 1 || e.target !== e.currentTarget) return;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        drag.current = { from: { x: e.clientX, y: e.clientY }, view, moved: false };
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        const dx = e.clientX - d.from.x;
        const dy = e.clientY - d.from.y;
        if (!d.moved && Math.hypot(dx, dy) < 4) return;
        d.moved = true;
        setView({ ...d.view, x: d.view.x + dx, y: d.view.y + dy });
      }}
      onPointerUp={() => {
        if (drag.current && !drag.current.moved) onBackground?.();
        drag.current = null;
      }}
      onPointerCancel={() => (drag.current = null)}
      onDragOver={(e) => onDrop && e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        onDrop?.(e, toWorld(view, local(e)));
      }}
    >
      <S.World style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})` }}>
        {children(view.zoom)}
      </S.World>
      <S.Controls>
        <IconButton label={t('canvas.out')} onClick={() => step(-0.15)}>
          <Minus />
        </IconButton>
        <S.Zoom aria-live="polite">{Math.round(view.zoom * 100)}%</S.Zoom>
        <IconButton label={t('canvas.in')} onClick={() => step(0.15)}>
          <Plus />
        </IconButton>
        <IconButton label={t('canvas.fit')} onClick={seeAll}>
          <Maximize />
        </IconButton>
      </S.Controls>
      <Minimap rects={rects} view={view} size={size} onMove={setView} />
    </S.Box>
  );
});
