import styled from 'styled-components';

export const Page = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.space.lg};
  min-width: 0;
`;

export const Crumbs = styled.nav`
  display: flex;
  align-items: center;
  gap: 6px;
  color: ${({ theme }) => theme.color.textMuted};
  font-size: ${({ theme }) => theme.fontSize.md};

  a {
    color: inherit;
  }

  svg {
    width: 14px;
    height: 14px;
  }
`;

export const Head = styled.header`
  display: flex;
  align-items: flex-start;
  gap: ${({ theme }) => theme.space.md};
  flex-wrap: wrap;

  > div {
    flex: 1;
    min-width: 0;
  }

  h1 {
    display: flex;
    align-items: center;
    gap: ${({ theme }) => theme.space.sm};
    flex-wrap: wrap;
    margin: 0;
    font-family: ${({ theme }) => theme.fonts.title};
    font-size: ${({ theme }) => theme.fontSize.xxl};
    font-weight: 800;
  }

  p {
    margin: 4px 0 0;
    color: ${({ theme }) => theme.color.textMuted};
  }

  code {
    font-family: ${({ theme }) => theme.fonts.mono};
    font-size: ${({ theme }) => theme.fontSize.sm};
  }
`;

export const Layout = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) 300px;
  gap: ${({ theme }) => theme.space.xl};
  align-items: start;

  @media (max-width: 900px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

export const Main = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.space.xl};
  min-width: 0;

  h2 {
    margin: 0 0 ${({ theme }) => theme.space.sm};
    font-size: ${({ theme }) => theme.fontSize.lg};
  }
`;

export const When = styled.div`
  display: flex;
  gap: ${({ theme }) => theme.space.md};
  padding: ${({ theme }) => theme.space.lg};
  border-radius: ${({ theme }) => theme.radius.lg};
  background: ${({ theme }) => theme.color.accentSoft};

  svg {
    flex-shrink: 0;
    color: ${({ theme }) => theme.color.accent};
  }

  p {
    margin: 4px 0;
  }

  small {
    color: ${({ theme }) => theme.color.textMuted};
  }
`;

export const Instructions = styled.pre`
  margin: 0;
  padding: ${({ theme }) => theme.space.lg};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.lg};
  background: ${({ theme }) => theme.color.surface};
  font-family: ${({ theme }) => theme.fonts.ui};
  font-size: ${({ theme }) => theme.fontSize.md};
  line-height: 1.6;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
`;
