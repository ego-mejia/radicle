import styled from 'styled-components';
export { Columns } from '../../../../components/blocks/Waves/style';

export const Hint = styled.p`
  margin: 0 0 ${({ theme }) => theme.space.md};
  color: ${({ theme }) => theme.color.textMuted};
  font-size: ${({ theme }) => theme.fontSize.sm};
`;
