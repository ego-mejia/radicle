import styled, { css } from 'styled-components';

const day = css<{ $typed: boolean }>`
  color: ${({ theme, $typed }) => ($typed ? theme.color.text : theme.color.textMuted)};
`;

export const Day = styled.span<{ $typed: boolean }>`
  ${day}
`;

/** Reads like the text around it and shows that it can be changed when pointed at. */
export const inCell = css`
  margin: -5px -8px;
  padding: 4px 7px;
  border: 1px solid transparent;
  border-radius: ${({ theme }) => theme.radius.sm};
  background: transparent;
  font: inherit;
  text-align: left;
  cursor: pointer;

  &:hover {
    border-color: ${({ theme }) => theme.color.border};
    background: ${({ theme }) => theme.color.surface2};
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.color.accent};
    outline-offset: 1px;
  }
`;

export const Button = styled.button<{ $typed: boolean }>`
  ${inCell}
  ${day}
`;

export const Field = styled.input`
  ${inCell}
  border-color: ${({ theme }) => theme.color.accent};
  background: ${({ theme }) => theme.color.surface};
  color: ${({ theme }) => theme.color.text};
  color-scheme: ${({ theme }) => theme.mode};
`;
