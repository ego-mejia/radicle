import styled from 'styled-components';

export const Form = styled.form`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.space.md};

  > p {
    margin: 0;
    color: ${({ theme }) => theme.color.textMuted};
  }
`;

/** On a phone each ticket is a block of its own. */
export const Table = styled.table`
  width: 100%;
  border-collapse: collapse;

  th {
    padding: 0 8px 6px 0;
    color: ${({ theme }) => theme.color.textMuted};
    font-size: ${({ theme }) => theme.fontSize.sm};
    font-weight: 600;
    text-align: left;
    white-space: nowrap;
  }

  td {
    padding: 4px 8px 4px 0;
    white-space: nowrap;
  }

  td:first-child {
    width: 100%;
  }

  td:nth-child(2) {
    min-width: 130px;
  }

  td:last-child {
    padding-right: 0;
  }

  label {
    display: inline-flex;
    gap: 6px;
    align-items: center;
    font-size: ${({ theme }) => theme.fontSize.md};
    cursor: pointer;
  }

  input[type='checkbox'] {
    margin: 0;
    accent-color: ${({ theme }) => theme.color.text};
  }

  small {
    display: block;
    margin-top: 3px;
    color: ${({ theme }) => theme.color.textMuted};
  }

  @media (max-width: 640px) {
    thead {
      display: none;
    }

    tr {
      display: grid;
      grid-template-columns: 1fr auto auto;
      gap: 6px 8px;
      align-items: center;
      padding: 10px 0;
      border-top: 1px solid ${({ theme }) => theme.color.border};
    }

    td {
      padding: 0;
    }

    td:first-child {
      grid-column: 1 / 3;
      width: auto;
    }

    td:nth-child(2) {
      grid-row: 2;
      min-width: 0;
    }

    td:nth-child(3) {
      grid-row: 2;
    }

    td:nth-child(4) {
      grid-row: 2;
    }

    td:last-child {
      grid-row: 1;
      grid-column: 3;
      justify-self: end;
    }
  }
`;

export const Wave = styled.span`
  padding: 2px 9px;
  border-radius: ${({ theme }) => theme.radius.full};
  background: ${({ theme }) => theme.color.surface2};
  font-size: ${({ theme }) => theme.fontSize.sm};
  font-weight: 600;
`;

export const Foot = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.space.md};
  align-items: end;
  justify-content: space-between;

  select {
    width: auto;
  }
`;
