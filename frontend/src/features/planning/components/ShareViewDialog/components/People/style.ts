import styled from 'styled-components';
import { Select } from '../../../../../../components/ui/Input';

export const Form = styled.form`
  display: flex;
  gap: ${({ theme }) => theme.space.sm};

  select {
    flex: 1;
    min-width: 0;
  }
`;

export const List = styled.ul`
  margin: ${({ theme }) => theme.space.sm} 0 0;
  padding: 0;
  list-style: none;

  li {
    display: flex;
    align-items: center;
    gap: ${({ theme }) => theme.space.sm};
    min-height: 48px;
    border-bottom: 1px solid ${({ theme }) => theme.color.border};
  }

  li > :last-child:not(span) {
    margin-left: auto;
  }
`;

export const Group = styled.span`
  display: inline-grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: ${({ theme }) => theme.color.surface2};
  color: ${({ theme }) => theme.color.textMuted};
`;

export const Level = styled(Select)`
  width: auto;
`;
