import styled from 'styled-components';

export const Picker = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.space.sm};
  min-width: 0;
`;

export const Chips = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: ${({ theme }) => theme.space.xs};
`;

export const Suggested = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;

  small {
    color: ${({ theme }) => theme.color.textMuted};
  }
`;

export const Suggestion = styled.button`
  height: 22px;
  padding: 0 7px;
  border: 1px dashed ${({ theme }) => theme.color.accent};
  border-radius: ${({ theme }) => theme.radius.sm};
  background: transparent;
  color: ${({ theme }) => theme.color.accentText};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSize.xs};
  cursor: pointer;

  &:hover {
    background: ${({ theme }) => theme.color.accentSoft};
  }
`;

export const Catalog = styled.details`
  font-size: ${({ theme }) => theme.fontSize.sm};

  summary {
    color: ${({ theme }) => theme.color.textMuted};
    cursor: pointer;
  }

  > ul {
    display: flex;
    flex-direction: column;
    gap: ${({ theme }) => theme.space.sm};
    max-height: 260px;
    margin: ${({ theme }) => theme.space.sm} 0 0;
    padding: 0;
    overflow: auto;
    list-style: none;
  }
`;

export const Head = styled.div`
  display: flex;
  align-items: baseline;
  gap: ${({ theme }) => theme.space.sm};
`;

export const Add = styled.button`
  flex: none;
  padding: 0 6px;
  border: 0;
  border-radius: ${({ theme }) => theme.radius.sm};
  background: ${({ theme }) => theme.color.accentSoft};
  color: ${({ theme }) => theme.color.accentText};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSize.xs};
  line-height: 20px;
  cursor: pointer;

  &:disabled {
    cursor: default;
    opacity: 0.6;
  }
`;

export const Rules = styled.ul`
  margin: 2px 0 0;
  padding-left: ${({ theme }) => theme.space.xl};
  color: ${({ theme }) => theme.color.textMuted};

  svg {
    width: 12px;
    height: 12px;
    margin-left: ${({ theme }) => theme.space.xs};
    vertical-align: -2px;
  }

  .holds {
    color: ${({ theme }) => theme.color.green};
  }

  .fails {
    color: ${({ theme }) => theme.color.danger};
  }
`;
