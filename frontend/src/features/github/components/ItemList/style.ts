import styled from 'styled-components';

export const Scroller = styled.div`
  overflow-x: auto;
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.lg};
  background: ${({ theme }) => theme.color.surface};
`;

export const Table = styled.table`
  width: 100%;
  border-collapse: collapse;

  th {
    padding: 8px 12px;
    border-bottom: 1px solid ${({ theme }) => theme.color.border};
    color: ${({ theme }) => theme.color.textMuted};
    font-size: ${({ theme }) => theme.fontSize.sm};
    font-weight: 600;
    text-align: left;
    white-space: nowrap;
  }

  td {
    padding: 9px 12px;
    border-bottom: 1px solid ${({ theme }) => theme.color.border};
  }

  tbody tr:last-child td {
    border-bottom: 0;
  }

  /* On a phone each one is a block: the title above, its state and its ticket below. */
  @media (max-width: 640px) {
    thead {
      display: none;
    }

    tbody tr {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      padding: 10px 12px;
      border-bottom: 1px solid ${({ theme }) => theme.color.border};
    }

    tbody tr:last-child {
      border-bottom: 0;
    }

    td {
      padding: 4px 0;
      border-bottom: 0;
    }
  }
`;

export const Title = styled.td`
  width: 100%;
  min-width: 260px;

  a {
    display: inline-flex;
    align-items: baseline;
    gap: 6px;
    color: ${({ theme }) => theme.color.text};
    text-decoration: none;
  }

  a:hover span:last-child {
    text-decoration: underline;
  }

  @media (max-width: 640px) {
    min-width: 0;
    overflow-wrap: anywhere;
  }
`;

export const Meta = styled.div`
  margin-top: 2px;
  color: ${({ theme }) => theme.color.textMuted};
  font-size: ${({ theme }) => theme.fontSize.sm};
  overflow-wrap: anywhere;
`;

export const Tickets = styled.div`
  display: flex;
  flex-wrap: wrap;
  min-width: 100px;

  @media (max-width: 640px) {
    min-width: 0;
  }

  align-items: center;
  gap: 6px;
`;

export const Empty = styled.p`
  margin: 0;
  padding: ${({ theme }) => theme.space.xl};
  border: 1px dashed ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.lg};
  color: ${({ theme }) => theme.color.textMuted};
  text-align: center;
`;
