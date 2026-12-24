import styled from 'styled-components';
import { Detail as Base } from '../PromptReview/style';

export { Head } from '../PromptReview/style';

export const Detail = styled(Base)`
  > button {
    align-self: flex-start;
  }
`;

export const Body = styled.p`
  margin: 0;
  padding: ${({ theme }) => theme.space.md};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.md};
  background: ${({ theme }) => theme.color.surface};
  white-space: pre-wrap;
`;

export const Muted = styled.p`
  margin: 0;
  color: ${({ theme }) => theme.color.textMuted};
  font-size: ${({ theme }) => theme.fontSize.sm};
`;
