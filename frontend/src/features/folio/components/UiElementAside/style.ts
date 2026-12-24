import styled from 'styled-components';

export const Wrap = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.space.xl};
  font-size: ${({ theme }) => theme.fontSize.md};
`;

export const Title = styled.h2`
  margin: ${({ theme }) => `0 0 ${theme.space.sm}`};
  font-size: ${({ theme }) => theme.fontSize.md};
  font-weight: 700;
`;

export const List = styled.ul<{ $avoid: boolean }>`
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;

  li {
    padding-left: 12px;
    border-left: 3px solid
      ${({ theme, $avoid }) => ($avoid ? theme.color.danger : theme.color.accent)};
    line-height: 1.5;
  }
`;

export const Tokens = styled.ul`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.space.sm};
  margin: 0;
  padding: 0;
  list-style: none;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSize.sm};

  li {
    display: grid;
    grid-template-columns: 34px minmax(0, 1fr);
    column-gap: ${({ theme }) => theme.space.sm};
    align-items: center;
  }
  b {
    font-weight: 600;
    overflow-wrap: anywhere;
  }
  li > span:last-child {
    grid-column: 2;
    color: ${({ theme }) => theme.color.textMuted};
    overflow-wrap: anywhere;
  }
`;

export const Swatches = styled.span`
  display: flex;

  i {
    width: 18px;
    height: 18px;
    border: 1px solid ${({ theme }) => theme.color.border};
    border-radius: ${({ theme }) => theme.radius.sm};
  }
  i + i {
    margin-left: -4px;
  }
`;

export const Call = styled.code`
  color: ${({ theme }) => theme.color.textMuted};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSize.sm};
  overflow-wrap: anywhere;
`;
