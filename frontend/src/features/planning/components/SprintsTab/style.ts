import styled from 'styled-components';
import type { ProjectColorName } from '../../../../styles/theme';

/** The table the planning lists use. */
export const Table = styled.table`
  width: 100%;
  border-collapse: collapse;
  background: ${({ theme }) => theme.color.surface};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.md};
  font-size: ${({ theme }) => theme.fontSize.md};

  th,
  td {
    padding: ${({ theme }) => `${theme.space.sm} ${theme.space.md}`};
    border-bottom: 1px solid ${({ theme }) => theme.color.border};
    text-align: left;
    white-space: nowrap;
  }

  th {
    color: ${({ theme }) => theme.color.textMuted};
    font-size: ${({ theme }) => theme.fontSize.sm};
    font-weight: 600;
  }

  td:nth-child(2) {
    width: 40%;
    white-space: normal;
  }

  td:nth-child(2) a {
    margin-right: ${({ theme }) => theme.space.sm};
    color: ${({ theme }) => theme.color.text};
    font-weight: 600;
  }

  @media (max-width: 760px) {
    display: block;
    overflow-x: auto;
  }
`;

export const Project = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSize.sm};
`;

export const Dot = styled.span<{ $tone?: ProjectColorName }>`
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: ${({ theme, $tone }) => ($tone ? theme.project[$tone] : theme.color.textMuted)};
`;

export const Board = styled.small`
  display: block;
  color: ${({ theme }) => theme.color.textMuted};
  font-size: ${({ theme }) => theme.fontSize.xs};
`;
