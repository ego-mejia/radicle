import styled from 'styled-components';

export const List = styled.ol`
  display: grid;
  gap: ${({ theme }) => theme.space.sm};
  margin: 0;
  padding: 0;
  list-style: none;
`;

export const Row = styled.li`
  display: grid;
  grid-template-columns: minmax(80px, 30%) 1fr auto;
  align-items: center;
  gap: ${({ theme }) => theme.space.xs} ${({ theme }) => theme.space.sm};
  font-size: ${({ theme }) => theme.fontSize.md};
`;

export const Label = styled.span`
  overflow: hidden;
  color: ${({ theme }) => theme.color.text};
  text-overflow: ellipsis;
  white-space: nowrap;
`;

export const Track = styled.span`
  position: relative;
  height: 8px;
  border-radius: ${({ theme }) => theme.radius.full};
  background: ${({ theme }) => theme.color.surface2};
  overflow: hidden;
`;

/** From the likely value to the most: a line that ends in a tick. */
export const Most = styled.span`
  position: absolute;
  top: 0;
  left: 0;
  height: 100%;
  border-right: 2px solid ${({ theme }) => theme.color.textMuted};
  background: linear-gradient(
      ${({ theme }) => theme.color.textMuted},
      ${({ theme }) => theme.color.textMuted}
    )
    center / 100% 2px no-repeat;
`;

export const Fill = styled.span`
  position: relative;
  display: block;
  height: 100%;
  border-radius: inherit;
  background: ${({ theme }) => theme.color.accent};
`;

export const Value = styled.strong`
  color: ${({ theme }) => theme.color.text};
  font-variant-numeric: tabular-nums;
`;

export const UpTo = styled.span`
  color: ${({ theme }) => theme.color.textMuted};
  font-weight: 400;
`;

export const Note = styled.span`
  grid-column: 1 / -1;
  color: ${({ theme }) => theme.color.textMuted};
  font-size: ${({ theme }) => theme.fontSize.xs};
`;
