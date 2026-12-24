import styled from 'styled-components';

export const List = styled.ol`
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin: 0 -8px;
  padding: 0;
  list-style: none;
`;

export const Step = styled.button`
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 2px 8px;
  align-items: center;
  width: 100%;
  padding: 8px;
  border: 0;
  border-radius: ${({ theme }) => theme.radius.md};
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;

  &:hover,
  &:focus-visible,
  &[aria-pressed='true'] {
    background: ${({ theme }) => theme.color.surface2};
    outline: none;
  }

  b {
    font-weight: 650;
    overflow-wrap: anywhere;
  }

  small,
  p {
    grid-column: 1 / -1;
    margin: 0;
    color: ${({ theme }) => theme.color.textMuted};
    font-size: ${({ theme }) => theme.fontSize.sm};
    line-height: 1.45;
    overflow-wrap: anywhere;
  }

  p {
    color: ${({ theme }) => theme.color.text};
    white-space: pre-line;
  }
`;
