import styled from 'styled-components';

export const Item = styled.li`
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: ${({ theme }) => theme.space.md};
  align-items: start;
  padding: ${({ theme }) => `${theme.space.md} 0`};
  border-top: 1px solid ${({ theme }) => theme.color.border};

  &:first-child {
    border-top: 0;
  }
`;

export const Check = styled.button<{ $done: boolean }>`
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  padding: 0;
  border: 1.5px solid ${({ theme, $done }) => ($done ? 'transparent' : theme.color.textMuted)};
  border-radius: 50%;
  background: ${({ theme, $done }) => ($done ? theme.color.accentFill : 'transparent')};
  color: ${({ theme, $done }) => ($done ? theme.color.onAccent : 'transparent')};
  cursor: ${({ $done }) => ($done ? 'default' : 'pointer')};

  svg {
    width: 13px;
    height: 13px;
  }
  &:not(:disabled):hover,
  &:focus-visible {
    color: ${({ theme, $done }) => ($done ? theme.color.onAccent : theme.color.text)};
  }
`;

export const Toggle = styled.button`
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  border-radius: ${({ theme }) => theme.radius.md};
  background: none;
  color: ${({ theme }) => theme.color.textMuted};
  cursor: pointer;

  svg {
    width: 16px;
    height: 16px;
  }
  &[aria-expanded='true'] svg {
    transform: rotate(180deg);
  }
  &:hover {
    background: ${({ theme }) => theme.color.surface2};
    color: ${({ theme }) => theme.color.text};
  }
`;

export const Panel = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.space.sm};
  margin-top: ${({ theme }) => theme.space.sm};
`;

export const Source = styled.p`
  margin: 0;
  color: ${({ theme }) => theme.color.textMuted};
  font-size: ${({ theme }) => theme.fontSize.sm};
  overflow-wrap: anywhere;

  q {
    display: block;
    margin-top: 2px;
    font-style: italic;
  }
`;

export const Actions = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: ${({ theme }) => theme.space.sm};
`;

// Looks like a small button; the file input inside keeps the keyboard and the label.
export const Upload = styled.label`
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.md};
  font-size: ${({ theme }) => theme.fontSize.sm};
  font-weight: 600;
  cursor: pointer;

  svg {
    width: 14px;
    height: 14px;
  }
  input {
    position: absolute;
    inset: 0;
    opacity: 0;
    cursor: pointer;
    font-size: 0;
  }
  &:hover {
    background: ${({ theme }) => theme.color.surface2};
  }
  &:focus-within {
    outline: 2px solid ${({ theme }) => theme.color.text};
    outline-offset: 2px;
  }
`;
