import styled from 'styled-components';
import type { Arrow } from '../../../../lib/ticketMap';

export const Lines = styled.svg`
  position: absolute;
  top: 0;
  left: 0;
  width: 1px;
  height: 1px;
  overflow: visible;
  pointer-events: none;
`;

export const Head = styled.marker.attrs({ markerWidth: 8, markerHeight: 8 })`
  path {
    fill: context-stroke;
  }
`;

/** Green once what blocked is done; dashed when it is not in order. */
export const Line = styled.path<{ $state: Arrow['state'] }>`
  fill: none;
  stroke: ${({ theme, $state }) =>
    $state === 'done'
      ? theme.color.green
      : $state === 'early'
        ? theme.color.warning
        : theme.color.textMuted};
  stroke-width: ${({ $state }) => ($state === 'done' ? 2.25 : 1.75)};
  stroke-dasharray: ${({ $state }) => ($state === 'early' ? '6 5' : 'none')};
  marker-end: url(#map-arrow);
`;

/** A dot on the line until the pointer or the keyboard gets to it. */
export const Remove = styled.button`
  position: absolute;
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  background: none;
  color: ${({ theme }) => theme.color.text};
  cursor: pointer;
  transform: translate(-50%, -50%);

  &::before {
    content: '';
    grid-area: 1 / 1;
    width: 8px;
    height: 8px;
    border: 1px solid ${({ theme }) => theme.color.textMuted};
    border-radius: 50%;
    background: ${({ theme }) => theme.color.surface};
  }

  svg {
    z-index: 1;
    grid-area: 1 / 1;
    width: 13px;
    height: 13px;
    opacity: 0;
  }

  &:hover::before,
  &:focus-visible::before {
    width: 22px;
    height: 22px;
    border-color: ${({ theme }) => theme.color.text};
  }

  &:hover svg,
  &:focus-visible svg {
    opacity: 1;
  }

  &:focus-visible {
    outline: none;
  }
`;

/** For who can't see the line. */
export const Said = styled.span`
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
`;
