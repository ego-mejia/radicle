import styled from 'styled-components';

export const Style = styled.div`
  display: grid;
  justify-items: start;
  gap: ${({ theme }) => theme.space.md};
`;

export const Example = styled.div<{ $direct: boolean }>`
  display: grid;
  gap: ${({ theme }) => theme.space.sm};
  width: 100%;
  padding: ${({ theme }) => theme.space.md};
  border-radius: ${({ theme }) => theme.radius.md};
  background: ${({ theme, $direct }) => ($direct ? theme.color.accentSoft : theme.color.surface2)};

  p {
    margin: 0;
    color: ${({ theme, $direct }) => ($direct ? theme.color.text : theme.color.textMuted)};
    font-size: ${({ theme }) => theme.fontSize.sm};
  }

  small {
    color: ${({ theme }) => theme.color.textMuted};
  }
`;

export const Rules = styled.ul`
  display: grid;
  gap: ${({ theme }) => theme.space.xs};
  margin: 0;
  padding-left: ${({ theme }) => theme.space.lg};
  font-size: ${({ theme }) => theme.fontSize.sm};
`;
