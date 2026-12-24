import styled from 'styled-components';

export const Root = styled.ul`
  margin: 0;
  padding: 0;
  list-style: none;
`;

export const Item = styled.li`
  font-size: ${({ theme }) => theme.fontSize.md};
`;

export const Line = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: ${({ theme }) => theme.space.sm};
  padding: ${({ theme }) => theme.space.xs} 0;
  color: ${({ theme }) => theme.color.text};
`;

export const Children = styled.ul`
  margin: 0 0 0 ${({ theme }) => theme.space.sm};
  padding: 0 0 0 ${({ theme }) => theme.space.lg};
  border-left: 2px solid ${({ theme }) => theme.color.border};
  list-style: none;
`;
