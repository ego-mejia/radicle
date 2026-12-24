import styled from 'styled-components';

export { Alert as Public } from '../../../github/components/ConnectionBar/style';

export const Path = styled.p`
  margin: 0;
  color: ${({ theme }) => theme.color.textMuted};
  overflow-wrap: anywhere;

  code {
    color: ${({ theme }) => theme.color.text};
    font-family: ${({ theme }) => theme.fonts.mono};
    font-size: ${({ theme }) => theme.fontSize.sm};
  }
`;
