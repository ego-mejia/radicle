import styled from 'styled-components';

type Align = { $align: 'left' | 'right' };

export const Scroll = styled.div`
  overflow-x: auto;
`;

export const Table = styled.table`
  width: 100%;
  border-collapse: collapse;
  font-size: ${({ theme }) => theme.fontSize.md};
`;

export const Th = styled.th<Align>`
  padding: ${({ theme }) => theme.space.xs} ${({ theme }) => theme.space.sm};
  border-bottom: 1px solid ${({ theme }) => theme.color.border};
  text-align: ${({ $align }) => $align};
  white-space: nowrap;
`;

export const Sort = styled.button`
  padding: 0;
  border: 0;
  background: none;
  color: ${({ theme }) => theme.color.textMuted};
  font: inherit;
  font-size: ${({ theme }) => theme.fontSize.sm};
  font-weight: 600;
  cursor: pointer;

  &:hover {
    color: ${({ theme }) => theme.color.text};
  }
`;

export const Td = styled.td<Align>`
  padding: ${({ theme }) => theme.space.xs} ${({ theme }) => theme.space.sm};
  border-bottom: 1px solid ${({ theme }) => theme.color.border};
  color: ${({ theme }) => theme.color.text};
  text-align: ${({ $align }) => $align};
  font-variant-numeric: tabular-nums;
`;
