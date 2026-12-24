import styled from 'styled-components';

export const List = styled.ul`
  /* The same height with one result or twelve, so the dialog doesn't move while typing. */
  height: 260px;
  margin: 0;
  padding: 0;
  overflow-y: auto;
  list-style: none;

  button {
    display: flex;
    align-items: center;
    gap: ${({ theme }) => theme.space.sm};
    width: 100%;
    padding: 8px;
    border: 0;
    border-radius: ${({ theme }) => theme.radius.md};
    background: none;
    color: ${({ theme }) => theme.color.text};
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  button:hover,
  button:focus-visible {
    background: ${({ theme }) => theme.color.surface2};
  }

  code {
    flex: none;
    color: ${({ theme }) => theme.color.textMuted};
    font-family: ${({ theme }) => theme.fonts.mono};
    font-size: ${({ theme }) => theme.fontSize.sm};
  }

  button > span:last-child {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`;

export const Empty = styled.li`
  padding: 8px;
  color: ${({ theme }) => theme.color.textMuted};
`;
