import styled from 'styled-components';

export const Box = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.space.sm};
`;

export const Score = styled.p`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.space.md};
  margin: 0;

  b {
    font-family: ${({ theme }) => theme.fonts.title};
    font-size: ${({ theme }) => theme.fontSize.xl};
  }

  small {
    color: ${({ theme }) => theme.color.textMuted};
  }
`;

export const Bar = styled.span`
  display: flex;
  flex: 1;
  max-width: 280px;
  gap: 2px;
  height: 8px;

  i {
    flex: 1;
    border-radius: 2px;
    background: ${({ theme }) => theme.color.danger};
  }

  i[data-ok='true'] {
    background: ${({ theme }) => theme.color.catDone};
  }
`;

export const Console = styled.pre`
  margin: 0;
  max-height: 320px;
  padding: ${({ theme }) => theme.space.md};
  border-radius: ${({ theme }) => theme.radius.md};
  background: ${({ theme }) => theme.color.hero};
  color: ${({ theme }) => theme.color.heroText};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSize.sm};
  line-height: 1.55;
  white-space: pre-wrap;
  overflow: auto;
`;

export const Muted = styled.p`
  margin: 0;
  color: ${({ theme }) => theme.color.textMuted};
`;

export const Foot = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.space.md};
  flex-wrap: wrap;
`;
