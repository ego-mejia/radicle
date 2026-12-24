import styled, { css } from 'styled-components';
import { accentLink } from '../../../../styles/marks';

export const Stack = styled.div`
  display: grid;
  gap: ${({ theme }) => theme.space.lg};
  min-width: 0;
`;

export const Box = styled.section`
  display: grid;
  align-content: start;
  gap: ${({ theme }) => theme.space.md};
  min-width: 0;
  padding: ${({ theme }) => theme.space.lg};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.lg};
  background: ${({ theme }) => theme.color.surface};

  h2 {
    margin: 0;
    font-size: ${({ theme }) => theme.fontSize.lg};
    font-weight: 700;
  }
`;

export const Two = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr));
  gap: ${({ theme }) => theme.space.lg};
`;

export const Head = styled.header`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.space.sm} ${({ theme }) => theme.space.lg};
`;

export const Legend = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.space.md};
  color: ${({ theme }) => theme.color.textMuted};
  font-size: ${({ theme }) => theme.fontSize.sm};

  span {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
`;

const fill = css<{ $real?: boolean }>`
  background: ${({ theme, $real }) => ($real ? theme.color.accentFill : theme.color.catTodo)};
`;

export const Swatch = styled.i<{ $real?: boolean }>`
  width: 12px;
  height: 12px;
  border-radius: 3px;
  ${fill}
`;

export const Bars = styled.div`
  display: grid;
  gap: ${({ theme }) => theme.space.md};
`;

export const Row = styled.div`
  display: grid;
  grid-template-columns: minmax(80px, 150px) minmax(0, 1fr) 96px 48px;
  align-items: center;
  gap: ${({ theme }) => theme.space.md};

  > span {
    display: grid;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    font-variant-numeric: tabular-nums;
  }

  small {
    color: ${({ theme }) => theme.color.textMuted};
    font-size: ${({ theme }) => theme.fontSize.xs};
  }

  b {
    font-family: ${({ theme }) => theme.fonts.mono};
    text-align: right;
  }

  @media (max-width: 560px) {
    grid-template-columns: minmax(0, 1fr) auto auto;

    > div {
      grid-column: 1 / -1;
      grid-row: 2;
    }
  }
`;

export const Pair = styled.div<{ $few: boolean }>`
  display: grid;
  gap: 3px;
  opacity: ${({ $few }) => ($few ? 0.45 : 1)};
`;

export const Bar = styled.div<{ $real?: boolean }>`
  height: 9px;
  min-width: 3px;
  border-radius: 4px;
  ${fill}
`;

export const Note = styled.p`
  max-width: 72ch;
  margin: 0;
  color: ${({ theme }) => theme.color.textMuted};
  font-size: ${({ theme }) => theme.fontSize.sm};
`;

export const Worst = styled.ul`
  display: grid;
  margin: 0;
  padding: 0;
  list-style: none;

  li {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    gap: 2px ${({ theme }) => theme.space.md};
    padding: ${({ theme }) => theme.space.sm} 0;
    border-top: 1px solid ${({ theme }) => theme.color.border};
  }

  li:first-child {
    border-top: 0;
  }

  a {
    ${accentLink}
    font-family: ${({ theme }) => theme.fonts.mono};
    font-size: ${({ theme }) => theme.fontSize.sm};
  }

  span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  small {
    grid-column: 2;
    grid-row: 2;
    color: ${({ theme }) => theme.color.textMuted};
  }

  b {
    grid-column: 3;
    font-family: ${({ theme }) => theme.fonts.mono};
  }
`;

export const Table = styled.table`
  width: 100%;
  border-collapse: collapse;
  font-variant-numeric: tabular-nums;

  th {
    padding: 0 0 6px;
    color: ${({ theme }) => theme.color.textMuted};
    font-size: ${({ theme }) => theme.fontSize.sm};
    font-weight: 600;
    text-align: left;
  }

  td {
    padding: 6px 0;
    border-top: 1px solid ${({ theme }) => theme.color.border};
  }
`;
