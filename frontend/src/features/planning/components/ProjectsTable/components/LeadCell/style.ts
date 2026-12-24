import styled from 'styled-components';
import { inCell } from '../DateCell/style';

export const Select = styled.select<{ $empty: boolean }>`
  ${inCell}
  /* A select adds its own padding: this lines its text up with the other cells. */
  margin: -5px ${({ $empty }) => ($empty ? '0 -5px -12px' : '0 -5px -8px')};
  max-width: 180px;
  color: ${({ theme, $empty }) => ($empty ? theme.color.textMuted : theme.color.text)};
  color-scheme: ${({ theme }) => theme.mode};
`;
