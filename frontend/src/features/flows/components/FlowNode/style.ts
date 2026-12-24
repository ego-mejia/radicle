import styled from 'styled-components';
import { HEAD, NODE_W, PORT_ROW } from '../../lib/layout';

type Look = { $selected: boolean; $target: boolean; $wrong: boolean };

export const Node = styled.div<Look>`
  position: absolute;
  z-index: ${({ $selected }) => ($selected ? 3 : 1)};
  width: ${NODE_W}px;
  border-radius: ${({ theme }) => theme.radius.lg};
  background: ${({ theme }) => theme.color.surface};
  cursor: default;
  /* A ring, not a border, so the ways in and out stay where the lines expect them. */
  box-shadow:
    0 0 0
      ${({ theme, $selected, $target, $wrong }) =>
        $selected || $target
          ? `2px ${theme.color.accent}`
          : `1px ${$wrong ? theme.color.warning : theme.color.border}`},
    0 ${({ $selected }) => ($selected ? '10px 28px' : '1px 3px')}
      ${({ theme }) => (theme.mode === 'dark' ? 'rgb(0 0 0 / 0.5)' : 'rgb(22 23 26 / 0.12)')};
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
