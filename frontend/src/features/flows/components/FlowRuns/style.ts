import styled from 'styled-components';
import { waits, type Look } from '../../lib/progress';

export { Muted } from '../Inspector/style';

export const Wrap = styled.section`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: ${({ theme }) => theme.space.md};
`;

/** A table on a computer and a card per run on a phone. */
export const Table = styled.table`
  width: 100%;
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.lg};
  border-spacing: 0;
  background: ${({ theme }) => theme.color.surface};
  font-size: ${({ theme }) => theme.fontSize.md};

  th,
  td {
    padding: 10px 12px;
    text-align: left;
    white-space: nowrap;
  }

  th {
    color: ${({ theme }) => theme.color.textMuted};
    font-size: ${({ theme }) => theme.fontSize.sm};
    font-weight: 600;
  }

  td {
    border-top: 1px solid ${({ theme }) => theme.color.border};
  }

  tbody tr {
    position: relative;
  }

  tbody tr:hover {
    background: ${({ theme }) => theme.color.surface2};
  }

  @media (max-width: 900px) {
    &,
    tbody {
      display: block;
    }

    thead {
      display: none;
    }

    tbody tr {
      display: grid;
      grid-template-columns: 1fr auto;
      gap: 4px ${({ theme }) => theme.space.md};
      padding: 12px;
    }

    tbody tr + tr {
      border-top: 1px solid ${({ theme }) => theme.color.border};
    }

    td {
      display: flex;
      grid-column: 1 / -1;
      gap: 8px;
      align-items: center;
      padding: 0;
      border: 0;
      white-space: normal;
    }

    td[data-label]::before {
      content: attr(data-label);
      flex: none;
      width: 84px;
      color: ${({ theme }) => theme.color.textMuted};
      font-size: ${({ theme }) => theme.fontSize.sm};
    }
  }
`;

export const Ticket = styled.td`
  && {
    width: 100%;
    max-width: 0;
  }

  a {
    display: flex;
    gap: 8px;
    align-items: baseline;
    color: inherit;
    text-decoration: none;
  }

  /* The whole row opens the run. */
  a::after {
    content: '';
    position: absolute;
    inset: 0;
  }

  a:focus-visible {
    outline: none;
  }

  a:focus-visible::after {
    outline: 2px solid ${({ theme }) => theme.color.accent};
    outline-offset: -2px;
  }

  span:last-child {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  @media (max-width: 900px) {
    && {
      grid-column: 1;
      grid-row: 1;
      width: auto;
      max-width: none;
      min-width: 0;
    }

    a {
      min-width: 0;
    }
  }
`;

export const Key = styled.span`
  flex: none;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSize.sm};
`;

export const State = styled.td`
  @media (max-width: 900px) {
    && {
      grid-column: 2;
      grid-row: 1;
    }
  }
`;

export const Blocks = styled.span`
  display: inline-flex;
  flex-wrap: wrap;
  gap: 3px;
  /* Ten to a line. */
  width: max-content;
  max-width: 147px;
`;

/** A step of the run: green once done, and marked where it is. */
export const Block = styled.i<{ $look?: Look }>`
  /* Over the row's link, so its name shows. */
  position: relative;
  z-index: 1;
  width: 12px;
  height: 12px;
  border-radius: 3px;
  background: ${({ theme, $look }) =>
    $look === 'done'
      ? theme.color.accentFill
      : waits($look)
        ? theme.color.warning
        : theme.color.surface2};
  box-shadow: inset 0 0 0 1px
    ${({ theme, $look }) =>
      $look === 'done' || $look === 'ready' || $look === 'running'
        ? theme.color.accent
        : waits($look)
          ? theme.color.warning
          : theme.color.border};
`;
