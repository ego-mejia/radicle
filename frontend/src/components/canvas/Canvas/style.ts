import styled from 'styled-components';
import type { Viewport } from '../viewport';

const DOT = 20;

export const Box = styled.div.attrs<{ $view: Viewport }>(({ $view }) => ({
  style: {
    backgroundPosition: `${$view.x}px ${$view.y}px`,
    backgroundSize: `${DOT * $view.zoom}px ${DOT * $view.zoom}px`,
  },
}))<{ $view: Viewport }>`
  position: relative;
  flex: 1;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  background-color: ${({ theme }) => theme.color.bg};
  background-image: radial-gradient(
    circle,
    ${({ theme }) => theme.color.border} 1px,
    transparent 1.4px
  );
  cursor: grab;
  touch-action: none;
  user-select: none;

  &:active {
    cursor: grabbing;
  }
`;

/** Takes no pointer itself, so the background behind it can be dragged. */
export const World = styled.div`
  position: absolute;
  top: 0;
  left: 0;
  width: 0;
  height: 0;
  transform-origin: 0 0;
`;

export const Controls = styled.div`
  position: absolute;
  bottom: ${({ theme }) => theme.space.md};
  left: ${({ theme }) => theme.space.md};
  display: flex;
  align-items: center;
  padding: 2px;
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.md};
  background: ${({ theme }) => theme.color.surface};
  cursor: default;
`;

export const Zoom = styled.span`
  min-width: 42px;
  color: ${({ theme }) => theme.color.textMuted};
  font-size: ${({ theme }) => theme.fontSize.sm};
  font-variant-numeric: tabular-nums;
  text-align: center;
`;
