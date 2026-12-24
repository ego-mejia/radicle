import styled from 'styled-components';

export const Bar = styled.div`
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 4px;
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.lg};
  background: ${({ theme }) => theme.color.surface};
  overflow-x: auto;
`;

export const Item = styled.button`
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 10px;
  border: 0;
  border-radius: ${({ theme }) => theme.radius.md};
  background: none;
  color: ${({ theme }) => theme.color.text};
  font: inherit;
  font-size: ${({ theme }) => theme.fontSize.md};
  cursor: grab;

  &:hover,
  &:focus-visible {
    background: ${({ theme }) => theme.color.surface2};
    outline: none;
  }

  svg {
    width: 16px;
    height: 16px;
    color: ${({ theme }) => theme.color.textMuted};
  }
`;
