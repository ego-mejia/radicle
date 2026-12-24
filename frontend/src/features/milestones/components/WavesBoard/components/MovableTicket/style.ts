import styled from 'styled-components';

export const Item = styled.li<{ $dragging: boolean }>`
  position: relative;
  z-index: ${({ $dragging }) => ($dragging ? 2 : 'auto')};
  background: ${({ theme, $dragging }) => ($dragging ? theme.color.surface : 'transparent')};
  opacity: ${({ $dragging }) => ($dragging ? 0.9 : 1)};

  a:hover {
    text-decoration: underline;
  }
`;

export const Actions = styled.span`
  display: inline-flex;
  align-items: center;
  margin-left: auto;

  /* The size label already pushes to the right edge. */
  span + & {
    margin-left: ${({ theme }) => theme.space.xs};
  }
`;

export const Handle = styled.button`
  display: inline-grid;
  place-items: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: ${({ theme }) => theme.radius.sm};
  background: transparent;
  color: ${({ theme }) => theme.color.textMuted};
  cursor: grab;
  touch-action: none;

  &:hover {
    background: ${({ theme }) => theme.color.surface2};
    color: ${({ theme }) => theme.color.text};
  }

  svg {
    width: 14px;
    height: 14px;
  }
`;

export const Moved = styled.span`
  color: ${({ theme }) => theme.color.textMuted};
  font-size: ${({ theme }) => theme.fontSize.xs};
`;
