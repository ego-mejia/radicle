import * as Popover from '@radix-ui/react-popover';
import styled from 'styled-components';

export const Trigger = styled.button`
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  flex: none;
  padding: 0;
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.md};
  background: ${({ theme }) => theme.color.surface};
  cursor: pointer;

  &:hover {
    background: ${({ theme }) => theme.color.surface2};
  }
`;

export const Dot = styled.span<{ $color: string }>`
  width: 14px;
  height: 14px;
  border-radius: ${({ theme }) => theme.radius.full};
  background: ${({ $color }) => $color};
`;

export const Content = styled(Popover.Content)`
  padding: ${({ theme }) => theme.space.sm};
  background: ${({ theme }) => theme.color.surface};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.md};
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.18);
  z-index: 60;
`;

export const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(5, 24px);
  gap: 6px;
`;

export const Choice = styled.button<{ $color: string; $active: boolean }>`
  width: 24px;
  height: 24px;
  padding: 0;
  border: 2px solid ${({ theme, $active }) => ($active ? theme.color.text : theme.color.surface)};
  border-radius: ${({ theme }) => theme.radius.full};
  background: ${({ $color }) => $color};
  box-shadow: 0 0 0 1px ${({ theme }) => theme.color.border};
  cursor: pointer;
`;
