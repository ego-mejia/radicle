import styled from 'styled-components';
import { CARD_H, CARD_W } from '../../../../lib/ticketMap';

type State = { $moving: boolean; $target: boolean; $done: boolean; $waits: boolean };

export const Card = styled.div<State>`
  position: absolute;
  z-index: ${({ $moving }) => ($moving ? 3 : 1)};
  width: ${CARD_W}px;
  height: ${CARD_H}px;
  border-radius: ${({ theme }) => theme.radius.lg};
  background: ${({ theme, $done }) => ($done ? theme.color.accentSoft : theme.color.surface)};
  /* A ring, not a border, so the arrows end where the card does. */
  box-shadow:
    0 0 0
      ${({ theme, $target, $waits }) =>
        $target
          ? `2px ${theme.color.text}`
          : $waits
            ? `2px ${theme.color.warning}`
            : `1px ${theme.color.border}`},
    0 ${({ $moving }) => ($moving ? '10px 28px' : '1px 3px')}
      ${({ theme }) => (theme.mode === 'dark' ? 'rgb(0 0 0 / 0.5)' : 'rgb(22 23 26 / 0.12)')};
`;

export const Open = styled.button<{ $movable: boolean }>`
  display: flex;
  flex-direction: column;
  gap: 5px;
  width: 100%;
  height: 100%;
  padding: 10px 12px;
  border: 0;
  border-radius: inherit;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: ${({ $movable }) => ($movable ? 'grab' : 'pointer')};
  touch-action: none;

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.color.accent};
    outline-offset: 2px;
  }
`;

export const Top = styled.span`
  display: flex;
  gap: 6px;
  align-items: center;
  width: 100%;
  padding-right: 24px;
`;

export const Steps = styled.span<{ $waits: boolean }>`
  margin-left: auto;
  color: ${({ theme, $waits }) => ($waits ? theme.color.warning : theme.color.textMuted)};
  font-size: ${({ theme }) => theme.fontSize.sm};
  font-weight: ${({ $waits }) => ($waits ? 650 : 400)};
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
`;

export const Title = styled.span`
  display: -webkit-box;
  overflow: hidden;
  font-size: ${({ theme }) => theme.fontSize.md};
  font-weight: 600;
  line-height: 1.3;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
`;

/** A tick per step, green the ones that are done. */
export const Track = styled.span`
  position: absolute;
  right: 12px;
  bottom: 6px;
  left: 12px;
  display: flex;
  gap: 3px;
`;

export const Tick = styled.span<{ $on: boolean }>`
  flex: 1;
  height: 3px;
  border-radius: 2px;
  background: ${({ theme, $on }) => ($on ? theme.color.green : theme.color.border)};
`;

export const More = styled.div`
  position: absolute;
  top: 5px;
  right: 6px;

  button {
    width: 26px;
    height: 26px;
  }
`;

/** Drag it to the ticket that has to wait. */
export const Port = styled.span`
  position: absolute;
  top: calc(50% - 13px);
  right: -13px;
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  cursor: crosshair;
  touch-action: none;

  &::before {
    content: '';
    width: 11px;
    height: 11px;
    border: 2px solid ${({ theme }) => theme.color.textMuted};
    border-radius: 50%;
    background: ${({ theme }) => theme.color.surface};
  }

  &:hover::before {
    border-color: ${({ theme }) => theme.color.text};
    background: ${({ theme }) => theme.color.accentFill};
  }
`;
