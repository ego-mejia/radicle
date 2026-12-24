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
  gap: ${({ theme }) => theme.space.lg};
  flex-wrap: wrap;

  /* On a phone the switch and Share go under the text instead of squeezing it. */
  > div {
    flex: 1 1 240px;
    min-width: 0;
  }

  h1 {
    margin: 0;
    font-family: ${({ theme }) => theme.fonts.title};
    font-size: ${({ theme }) => theme.fontSize.xxl};
    font-weight: 800;
    line-height: 1.2;
  }

  p {
    margin: 4px 0 0;
    color: ${({ theme }) => theme.color.textMuted};
    font-size: ${({ theme }) => theme.fontSize.md};
  }
`;

export const Now = styled.p`
  display: inline-flex;
  align-items: center;
  gap: ${({ theme }) => theme.space.sm};
  margin-top: 10px !important;
  padding: 6px 10px;
  border-radius: ${({ theme }) => theme.radius.md};
  background: ${({ theme }) => theme.color.surface2};
  color: ${({ theme }) => theme.color.text} !important;

  svg {
    width: 15px;
    height: 15px;
    color: ${({ theme }) => theme.color.textMuted};
  }

  a {
    color: ${({ theme }) => theme.color.accentText};
    font-weight: 600;
  }
`;

export const Builtin = styled.p`
  max-width: 640px;
  margin-top: 10px !important;
  padding: 6px 10px;
  border-radius: ${({ theme }) => theme.radius.md};
  background: ${({ theme }) => theme.color.accentSoft};
  color: ${({ theme }) => theme.color.text} !important;
`;

export const Actions = styled.span`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: ${({ theme }) => theme.space.sm};
  padding-top: ${({ theme }) => theme.space.sm};
`;
