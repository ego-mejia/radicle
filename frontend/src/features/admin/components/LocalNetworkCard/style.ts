import styled from 'styled-components';

export const Door = styled.div`
  display: grid;
  gap: ${({ theme }) => theme.space.md};

  small {
    color: ${({ theme }) => theme.color.textMuted};
  }
`;

export const Note = styled.p`
  display: flex;
  gap: ${({ theme }) => theme.space.sm};
  max-width: 72ch;
  margin: 0;
  padding: ${({ theme }) => theme.space.md};
  border-radius: ${({ theme }) => theme.radius.md};
  background: ${({ theme }) => theme.color.surface2};

  svg {
    flex: none;
    width: 18px;
    height: 18px;
    color: ${({ theme }) => theme.color.warning};
  }

  code {
    font-family: ${({ theme }) => theme.fonts.mono};
    overflow-wrap: anywhere;
  }
`;
