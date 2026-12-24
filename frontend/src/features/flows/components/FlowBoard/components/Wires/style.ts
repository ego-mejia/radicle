import styled from 'styled-components';

export const Lines = styled.svg`
  position: absolute;
  top: 0;
  left: 0;
  width: 1px;
  height: 1px;
  overflow: visible;
  pointer-events: none;
`;

export const Arrow = styled.marker.attrs({ markerWidth: 8, markerHeight: 8 })`
  path {
    fill: context-stroke;
  }
`;

export const Line = styled.g<{ $selected: boolean; $loop: boolean; $passed: boolean }>`
  path {
    fill: none;
  }

  .hit {
    stroke: transparent;
    stroke-width: 16;
    pointer-events: stroke;
    cursor: pointer;
  }

  .line {
    stroke: ${({ theme, $selected, $passed }) =>
      $selected ? theme.color.text : $passed ? theme.color.green : theme.color.textMuted};
    stroke-width: ${({ $selected, $passed }) => ($selected || $passed ? 2.5 : 1.75)};
    stroke-dasharray: ${({ $loop }) => ($loop ? '6 5' : 'none')};
    marker-end: url(#flow-arrow);
  }

  .hit:hover + .line {
    stroke: ${({ theme }) => theme.color.text};
  }
`;

export const Draft = styled.path`
  fill: none;
  stroke: ${({ theme }) => theme.color.text};
  stroke-width: 2;
  stroke-dasharray: 4 5;
`;

/** Without a condition it is only a dot to press, or to reach with the keyboard. */
export const Label = styled.button<{ $bare: boolean }>`
  position: absolute;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 150px;
  min-width: 12px;
  min-height: 12px;
  padding: ${({ $bare }) => ($bare ? '0' : '2px 8px')};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.sm};
  background: ${({ theme }) => theme.color.surface};
  color: ${({ theme }) => theme.color.text};
  font: inherit;
  font-size: ${({ theme }) => theme.fontSize.sm};
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;
  transform: translate(-50%, -50%);

  &:empty {
    opacity: 0;
  }

  &:hover,
  &:focus-visible,
  &[aria-pressed='true'] {
    border-color: ${({ theme }) => theme.color.text};
    opacity: 1;
    outline: none;
  }

  span {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    padding: ${({ $bare }) => ($bare ? '2px 6px' : '0')};
    font-variant-numeric: tabular-nums;
  }

  svg {
    width: 13px;
    height: 13px;
  }
`;
