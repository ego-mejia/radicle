import styled from 'styled-components';

export const Tools = styled.div`
  display: grid;
  gap: ${({ theme }) => theme.space.sm};
  min-width: 0;
`;

export const Commits = styled.ul`
  display: grid;
  gap: 2px;
  margin: 0;
  padding: 0;
  color: ${({ theme }) => theme.color.text};
  font-size: ${({ theme }) => theme.fontSize.sm};
  list-style: none;

  li {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    gap: ${({ theme }) => theme.space.sm};
  }

  code,
  time {
    color: ${({ theme }) => theme.color.textMuted};
  }

  code {
    font-family: ${({ theme }) => theme.fonts.mono};
    font-size: ${({ theme }) => theme.fontSize.xs};
  }

  span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`;

export const Said = styled.p`
  margin: 0;
  color: ${({ theme }) => theme.color.textMuted};
  font-size: ${({ theme }) => theme.fontSize.sm};
`;

export const Conflicts = styled(Said)`
  color: ${({ theme }) => theme.color.danger};
`;

export const Actions = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: ${({ theme }) => theme.space.sm};

  select {
    width: auto;
    height: 28px;
    padding-top: 0;
    padding-bottom: 0;
    font-size: ${({ theme }) => theme.fontSize.sm};
  }
`;
