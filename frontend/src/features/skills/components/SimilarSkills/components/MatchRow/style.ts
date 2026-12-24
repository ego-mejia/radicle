import styled from 'styled-components';

export const Row = styled.li`
  display: flex;
  align-items: flex-start;
  gap: ${({ theme }) => theme.space.md};
  padding: ${({ theme }) => theme.space.md} 14px;

  & + & {
    border-top: 1px solid ${({ theme }) => theme.color.border};
  }

  > button {
    flex: none;
  }

  @media (max-width: 640px) {
    flex-wrap: wrap;

    > button {
      margin-left: 48px;
    }
  }
`;

export const What = styled.div`
  display: grid;
  flex: 1;
  gap: ${({ theme }) => theme.space.xs};
  min-width: 0;

  p {
    display: -webkit-box;
    margin: 0;
    overflow: hidden;
    font-size: ${({ theme }) => theme.fontSize.sm};
    overflow-wrap: anywhere;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
  }

  small {
    color: ${({ theme }) => theme.color.textMuted};
    font-size: ${({ theme }) => theme.fontSize.xs};
  }

  mark {
    border-radius: 3px;
    background: ${({ theme }) => theme.color.accentSoft};
    color: ${({ theme }) => theme.color.text};
    font-weight: 600;
  }

  @media (max-width: 640px) {
    flex-basis: calc(100% - 60px);
  }
`;

export const Name = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.space.sm};

  a {
    color: ${({ theme }) => theme.color.text};
    font-family: ${({ theme }) => theme.fonts.mono};
    font-size: ${({ theme }) => theme.fontSize.sm};
    font-weight: 600;
    text-decoration: none;

    &:hover {
      text-decoration: underline;
    }
  }
`;
