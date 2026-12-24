import styled from 'styled-components';

export const Stack = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.space.md};
`;

export const Bar = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.space.sm};
`;

export const Spacer = styled.span`
  flex: 1;
`;

export const Help = styled.p`
  margin: 0;
  color: ${({ theme }) => theme.color.textMuted};
`;
