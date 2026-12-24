import styled, { createGlobalStyle } from 'styled-components';

/** The host sizes the frame to the content, so the page grows with it instead of filling. */
export const Frame = createGlobalStyle`
  html, body, #root { height: auto; }

  body {
    background: ${({ theme }) => theme.color.surface};
  }
`;

export const Root = styled.main`
  padding: ${({ theme }) => theme.space.md};
`;

export const Message = styled.p`
  margin: 0;
  color: ${({ theme }) => theme.color.textMuted};
  font-size: ${({ theme }) => theme.fontSize.md};
`;

export const View = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.space.md};
`;

export const Title = styled.h1`
  margin: 0;
  font-size: ${({ theme }) => theme.fontSize.lg};
  color: ${({ theme }) => theme.color.text};
`;
