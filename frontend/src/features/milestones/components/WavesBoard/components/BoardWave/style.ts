import styled from 'styled-components';
export { Column, Tickets } from '../../../../../../components/blocks/Waves/style';

export const Empty = styled.li<{ $over: boolean }>`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: ${({ theme }) => theme.space.xs};
  min-height: 96px;
  padding: ${({ theme }) => theme.space.md};
  border: 1px dashed ${({ theme, $over }) => ($over ? theme.color.accentText : theme.color.border)};
  border-radius: ${({ theme }) => theme.radius.lg};
  background: ${({ theme, $over }) => ($over ? theme.color.accentSoft : 'transparent')};
  color: ${({ theme }) => theme.color.textMuted};
  font-size: ${({ theme }) => theme.fontSize.sm};

  svg {
    width: 14px;
    height: 14px;
  }
`;
