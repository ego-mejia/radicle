import styled, { css, keyframes } from 'styled-components';
import { HEAD, NODE_W, PORT_ROW } from '../../lib/layout';
import { waits, type Look } from '../../lib/progress';

type State = { $selected: boolean; $target: boolean; $wrong: boolean; $look?: Look };

const breathe = keyframes`
  50% { opacity: 0.25; }
`;

export const Node = styled.div<State>`
  position: absolute;
  z-index: ${({ $selected }) => ($selected ? 3 : 1)};
  width: ${NODE_W}px;
  border-radius: ${({ theme }) => theme.radius.lg};
  background: ${({ theme, $look }) =>
    $look === 'done' ? theme.color.accentSoft : theme.color.surface};
  cursor: default;
  /* A ring, not a border, so the ways in and out stay where the lines expect them. */
  box-shadow:
    0 0 0
      ${({ theme, $selected, $target, $wrong, $look }) =>
        waits($look)
          ? `2px ${theme.color.warning}`
          : $selected || $target || $look
            ? `2px ${theme.color.accent}`
            : `1px ${$wrong ? theme.color.warning : theme.color.border}`},
    0 ${({ $selected }) => ($selected ? '10px 28px' : '1px 3px')}
      ${({ theme }) => (theme.mode === 'dark' ? 'rgb(0 0 0 / 0.5)' : 'rgb(22 23 26 / 0.12)')};
`;

/** The check of a step that is done, on its corner. */
export const Done = styled.span`
  position: absolute;
  z-index: 1;
  top: -9px;
  right: -9px;
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border: 2px solid ${({ theme }) => theme.color.surface};
  border-radius: 50%;
  background: ${({ theme }) => theme.color.accentFill};
  color: ${({ theme }) => theme.color.onAccent};
  pointer-events: none;

  svg {
    width: 13px;
    height: 13px;
    stroke-width: 3;
  }
`;

/** What the current step is doing, under its node. */
export const Now = styled.span<{ $look: Look }>`
  position: absolute;
  top: calc(100% + 7px);
  left: 2px;
  display: flex;
  align-items: center;
  gap: 6px;
  color: ${({ theme, $look }) => (waits($look) ? theme.color.warning : theme.color.text)};
  font-size: ${({ theme }) => theme.fontSize.sm};
  font-weight: 650;
  white-space: nowrap;

  &::before {
    content: '';
    width: 9px;
    height: 9px;
    border: 1px solid ${({ theme }) => theme.color.text};
    border-radius: 50%;
    background: ${({ theme, $look }) =>
      waits($look) ? theme.color.warning : theme.color.accentFill};
    ${({ $look }) =>
      $look === 'running' &&
      css`
        animation: ${breathe} 1.6s ease-in-out infinite;
      `}
  }

  @media (prefers-reduced-motion: reduce) {
    &::before {
      animation: none;
    }
  }
`;

export const Tag = styled.span<{ $right?: boolean }>`
  position: absolute;
  top: -20px;
  ${({ $right }) => ($right ? 'right' : 'left')}: 2px;
  color: ${({ theme }) => theme.color.textMuted};
  font-size: ${({ theme }) => theme.fontSize.xs};
  font-weight: 600;
`;

export const Head = styled.button`
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  height: ${HEAD}px;
  padding: 0 14px 0 12px;
  border: 0;
  border-radius: ${({ theme }) => theme.radius.lg};
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: grab;
  touch-action: none;

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.color.accent};
    outline-offset: 2px;
  }
`;

export const Nobody = styled.span`
  display: grid;
  flex: none;
  place-items: center;
  width: 30px;
  height: 30px;
  border-radius: ${({ theme }) => theme.radius.md};
  background: ${({ theme }) => theme.color.surface2};
  color: ${({ theme }) => theme.color.textMuted};

  svg {
    width: 17px;
    height: 17px;
  }
`;

export const Name = styled.span`
  flex: 1;
  min-width: 0;

  b,
  small {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  b {
    font-size: ${({ theme }) => theme.fontSize.md};
    font-weight: 650;
  }

  small {
    color: ${({ theme }) => theme.color.textMuted};
    font-size: ${({ theme }) => theme.fontSize.sm};
  }
`;

export const Gate = styled.span`
  display: grid;
  flex: none;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: ${({ theme }) => theme.radius.sm};
  background: ${({ theme }) => theme.color.surface2};
  color: ${({ theme }) => theme.color.text};

  svg {
    width: 14px;
    height: 14px;
  }
`;

export const Hidden = styled.span`
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
`;

export const Ways = styled.ul`
  margin: 0;
  padding: 0 16px 6px;
  list-style: none;

  li {
    height: ${PORT_ROW}px;
    border-top: 1px solid ${({ theme }) => theme.color.border};
    color: ${({ theme }) => theme.color.text};
    font-size: ${({ theme }) => theme.fontSize.sm};
    line-height: ${PORT_ROW - 1}px;
    overflow: hidden;
    text-align: right;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`;

export const In = styled.span`
  position: absolute;
  top: ${HEAD / 2}px;
  left: 0;
  width: 10px;
  height: 18px;
  border: 2px solid ${({ theme }) => theme.color.surface};
  border-radius: 4px;
  background: ${({ theme }) => theme.color.textMuted};
  transform: translate(-50%, -50%);
  pointer-events: none;
`;

/** Bigger than it looks, so a finger or a quick mouse finds it. */
export const Out = styled.button<{ $free: boolean }>`
  position: absolute;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  background: none;
  cursor: crosshair;
  touch-action: none;
  transform: translate(-50%, -50%);

  &::before {
    content: '';
    position: absolute;
    top: 50%;
    left: 50%;
    width: 14px;
    height: 14px;
    border: 2px solid ${({ theme }) => theme.color.surface};
    border-radius: 50%;
    background: ${({ theme, $free }) => ($free ? theme.color.accent : theme.color.textMuted)};
    box-shadow: ${({ theme, $free }) => ($free ? `0 0 0 1px ${theme.color.text}` : 'none')};
    transform: translate(-50%, -50%);
    transition:
      width 0.12s,
      height 0.12s;
  }

  &:hover:not(:disabled)::before,
  &:focus-visible::before {
    width: 19px;
    height: 19px;
    background: ${({ theme }) => theme.color.accent};
    box-shadow: 0 0 0 1px ${({ theme }) => theme.color.text};
  }

  &:focus-visible {
    outline: none;
  }

  &:disabled {
    cursor: default;
  }

  @media (prefers-reduced-motion: reduce) {
    &::before {
      transition: none;
    }
  }
`;
