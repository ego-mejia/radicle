import styled from 'styled-components';
import { inCell } from '../DateCell/style';

export const Select = styled.select<{ $empty: boolean }>`
  ${inCell}
  margin: -5px 0;
  max-width: 180px;
  color: ${({ theme, $empty }) => ($empty ? theme.color.textMuted : theme.color.text)};
  color-scheme: ${({ theme }) => theme.mode};
`;
