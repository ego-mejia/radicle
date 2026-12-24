import styled from 'styled-components';

export const Wave = styled.span`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.space.sm};
  width: 100%;

  input {
    flex: 1;
    min-width: 0;
  }

  a {
    flex: none;
    color: ${({ theme }) => theme.color.textMuted};
    font-size: ${({ theme }) => theme.fontSize.sm};
  }

  a:hover {
    text-decoration: underline;
  }
`;
