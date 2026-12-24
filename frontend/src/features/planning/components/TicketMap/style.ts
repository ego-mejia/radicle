import styled from 'styled-components';
import { CARD_W } from '../../lib/ticketMap';

/** A wave: its name over its tickets, and where a dragged one would land. */
export const Column = styled.div<{ $target: boolean; $fresh?: boolean }>`
  position: absolute;
  top: 0;
  display: flex;
  gap: 8px;
  align-items: baseline;
  width: ${CARD_W}px;
  padding-top: 8px;
  color: ${({ theme }) => theme.color.textMuted};
  font-size: ${({ theme }) => theme.fontSize.sm};
  pointer-events: none;

  h3 {
    margin: 0;
    color: ${({ theme }) => theme.color.text};
    font-size: ${({ theme }) => theme.fontSize.md};
    font-weight: 700;
  }

  > :last-child:not(h3) {
    margin-left: auto;
    font-variant-numeric: tabular-nums;
  }

  &::before {
    content: '';
    position: absolute;
    inset: 0 -14px;
    border: 1.5px ${({ $fresh }) => ($fresh ? 'dashed' : 'solid')}
      ${({ theme, $target, $fresh }) =>
        $target ? theme.color.text : $fresh ? theme.color.border : 'transparent'};
    border-radius: ${({ theme }) => theme.radius.lg};
  }
`;

export const Now = styled.span`
  padding: 1px 8px;
  border-radius: ${({ theme }) => theme.radius.full};
  background: ${({ theme }) => theme.color.accentFill};
  color: ${({ theme }) => theme.color.onAccent};
  font-size: ${({ theme }) => theme.fontSize.xs};
  font-weight: 650;
`;

export const Draft = styled.path`
  fill: none;
  stroke: ${({ theme }) => theme.color.text};
  stroke-width: 2;
  stroke-dasharray: 4 5;
`;
