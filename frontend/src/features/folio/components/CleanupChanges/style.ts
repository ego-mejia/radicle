import styled from 'styled-components';

export const Scroll = styled.div`
  overflow-x: auto;
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.md};
  background: ${({ theme }) => theme.color.surface};
`;

export const Table = styled.table<{ $choosing: boolean }>`
  width: 100%;
  min-width: 520px;
  border-collapse: collapse;
  font-size: ${({ theme }) => theme.fontSize.sm};

  th,
  td {
    padding: ${({ theme }) => theme.space.sm} ${({ theme }) => theme.space.md};
    text-align: left;
    vertical-align: top;
  }

  th {
    color: ${({ theme }) => theme.color.textMuted};
    font-weight: 600;
    white-space: nowrap;
  }

  tbody tr {
    border-top: 1px solid ${({ theme }) => theme.color.border};
  }

  input {
    width: 16px;
    height: 16px;
    accent-color: ${({ theme }) => theme.color.accentFill};
  }

  /* On a phone each change is a card: why goes under the page, in sight. */
  @media (max-width: 640px) {
    min-width: 0;

    thead {
      display: none;
    }

    tbody tr {
      display: grid;
      grid-template-columns: ${({ $choosing }) => ($choosing ? '56px' : '108px')} minmax(0, 1fr);
      padding: ${({ theme }) => theme.space.sm} 0;
    }

    td {
      padding: 2px ${({ theme }) => theme.space.md};
    }

    td:not(:first-child) {
      grid-column: 2;
    }
  }
`;

export const Row = styled.tr<{ $off: boolean }>`
  > td:not(:first-child) {
    opacity: ${({ $off }) => ($off ? 0.55 : 1)};
  }
`;

export const Name = styled.td`
  min-width: 180px;
  font-weight: 500;
`;

export const Target = styled.span`
  color: ${({ theme }) => theme.color.text};
`;

export const Why = styled.td`
  color: ${({ theme }) => theme.color.textMuted};
`;

export const Muted = styled.span`
  color: ${({ theme }) => theme.color.textMuted};
`;

export const More = styled.button`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.space.xs};
  margin-top: ${({ theme }) => theme.space.xs};
  padding: 0;
  border: 0;
  background: none;
  color: ${({ theme }) => theme.color.textMuted};
  font: inherit;
  font-weight: 400;
  text-align: left;
  cursor: pointer;

  &:hover {
    color: ${({ theme }) => theme.color.text};
  }
`;

export const Rewrite = styled.tr`
  &&& {
    display: table-row;
    border-top: 0;
  }

  &&& > td {
    padding: 0 ${({ theme }) => theme.space.lg} ${({ theme }) => theme.space.lg};
  }

  @media (max-width: 640px) {
    &&& {
      display: block;
      padding: 0;
    }

    &&& > td {
      display: block;
      padding: 0 ${({ theme }) => theme.space.sm} ${({ theme }) => theme.space.md};
    }
  }
`;
