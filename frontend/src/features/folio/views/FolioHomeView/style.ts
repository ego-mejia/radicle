import { Link } from '@tanstack/react-router';
import styled from 'styled-components';
import { spaceTileColor } from '../../lib/tile';

export const Wrap = styled.div`
  max-width: 1120px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.space.xl};
`;

export const Top = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
`;

export const Heading = styled.h1`
  margin: 0;
  font-size: ${({ theme }) => theme.fontSize.xxl};
  letter-spacing: -0.02em;
`;

export const Sub = styled.p`
  margin: 0;
  color: ${({ theme }) => theme.color.textMuted};
`;

export const H2 = styled.h2`
  margin: 0 0 ${({ theme }) => theme.space.sm};
  font-size: ${({ theme }) => theme.fontSize.lg};
`;

export const Empty = styled.p`
  margin: 0;
  padding: ${({ theme }) => theme.space.lg};
  border: 1px dashed ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.lg};
  color: ${({ theme }) => theme.color.textMuted};
`;

export const Projects = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
  @media (max-width: 720px) {
    grid-template-columns: 1fr 1fr;
  }
  gap: ${({ theme }) => theme.space.sm};
`;

export const Project = styled(Link)`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.space.sm};
  height: 100%;
  padding: 12px 14px;
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.lg};
  background: ${({ theme }) => theme.color.surface};
  color: ${({ theme }) => theme.color.text};
  text-decoration: none;

  > span {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  b {
    font-weight: 600;
  }
  small {
    color: ${({ theme }) => theme.color.textMuted};
    font-size: ${({ theme }) => theme.fontSize.sm};
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  &:hover {
    border-color: ${({ theme }) => theme.color.accent};
  }
  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.color.accent};
    outline-offset: 2px;
  }
`;

export const Tile = styled.span<{ $seed: string; $small?: boolean }>`
  flex: none;
  width: ${({ $small }) => ($small ? '20px' : '32px')};
  height: ${({ $small }) => ($small ? '20px' : '32px')};
  border-radius: ${({ theme }) => theme.radius.md};
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: ${({ theme, $small }) => ($small ? theme.fontSize.xs : theme.fontSize.md)};
  font-weight: 700;
  color: ${({ theme, $seed }) => spaceTileColor(theme, $seed)};
  background: ${({ theme, $seed }) => `${spaceTileColor(theme, $seed)}22`};
`;

export const Space = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 8px;
`;

export const TableWrap = styled.div`
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.lg};
  background: ${({ theme }) => theme.color.surface};
  overflow: hidden;
`;

export const Table = styled.table`
  width: 100%;
  border-collapse: collapse;
  font-size: ${({ theme }) => theme.fontSize.sm};

  th {
    padding: 10px 14px;
    text-align: left;
    font-size: ${({ theme }) => theme.fontSize.xs};
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: ${({ theme }) => theme.color.textMuted};
    border-bottom: 1px solid ${({ theme }) => theme.color.border};
    white-space: nowrap;
  }
  td {
    padding: 10px 14px;
    border-bottom: 1px solid ${({ theme }) => theme.color.border};
    color: ${({ theme }) => theme.color.textMuted};
    white-space: nowrap;
  }
  th:last-child,
  td:last-child {
    text-align: right;
  }
  td:first-child {
    width: 100%;
    white-space: normal;
  }
  td:first-child a {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    color: ${({ theme }) => theme.color.text};
    font-weight: 600;
    text-decoration: none;
  }
  td:first-child a svg {
    flex: none;
    width: 16px;
    height: 16px;
    color: ${({ theme }) => theme.color.textMuted};
  }
  td:first-child a:hover {
    text-decoration: underline;
  }
  tbody tr:hover td {
    background: ${({ theme }) => theme.color.surface2};
  }
  tr:last-child td {
    border-bottom: 0;
  }

  @media (max-width: 720px) {
    thead {
      display: none;
    }
    tbody,
    tr,
    td {
      display: block;
    }
    tr {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 6px 10px;
      padding: 12px 14px;
      border-bottom: 1px solid ${({ theme }) => theme.color.border};
    }
    tr:last-child {
      border-bottom: 0;
    }
    td {
      padding: 0;
      border: 0;
    }
    td:first-child {
      grid-column: 1 / -1;
    }
    td:last-child {
      grid-column: 1 / -1;
      text-align: left;
      font-size: ${({ theme }) => theme.fontSize.xs};
    }
    tbody tr:hover td {
      background: none;
    }
  }
`;
