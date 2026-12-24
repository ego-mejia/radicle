import styled from 'styled-components';

export const Form = styled.form`
  display: flex;
  gap: ${({ theme }) => theme.space.sm};

  select {
    flex: 1;
    min-width: 0;
  }
`;

export const List = styled.ul`
  margin: ${({ theme }) => theme.space.sm} 0;
  padding: 0;
  list-style: none;

  li {
    display: flex;
    align-items: center;
    gap: ${({ theme }) => theme.space.sm};
    min-height: 48px;
    border-bottom: 1px solid ${({ theme }) => theme.color.border};
  }

  span:not([role='img']) {
    color: ${({ theme }) => theme.color.textMuted};
    font-size: ${({ theme }) => theme.fontSize.sm};
  }

  button {
    margin-left: auto;
  }
`;

export const Note = styled.p`
  display: flex;
  gap: ${({ theme }) => theme.space.sm};
  margin: 0;
  color: ${({ theme }) => theme.color.textMuted};
  font-size: ${({ theme }) => theme.fontSize.sm};

  svg {
    flex: none;
  }
`;
