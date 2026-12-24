import { createGlobalStyle } from 'styled-components';

export const GlobalStyle = createGlobalStyle`
  *, *::before, *::after { box-sizing: border-box; }

  html, body, #root { height: 100%; }

  input[type='radio'],
  input[type='checkbox'] {
    accent-color: ${({ theme }) => theme.color.accent};
  }

  html[data-density='compact'] td,
  html[data-density='compact'] th {
    padding-top: 4px;
    padding-bottom: 4px;
  }

  body {
    margin: 0;
    background: ${({ theme }) => theme.color.bg};
    color: ${({ theme }) => theme.color.text};
    font-family: ${({ theme }) => theme.fonts.ui};
    font-size: ${({ theme }) => theme.fontSize.md};
    line-height: 1.5;
    color-scheme: ${({ theme }) => theme.mode};
    -webkit-font-smoothing: antialiased;
  }

  /* App titles in Bricolage Grotesque (ADR 0047); a document's own text stays in Figtree. */
  h1,
  h2 {
    font-family: ${({ theme }) => theme.fonts.title};
  }

  h1 {
    font-weight: 800;
  }

  code, kbd, pre {
    font-family: ${({ theme }) => theme.fonts.mono};
    font-variant-ligatures: none;
  }

  a {
    color: ${({ theme }) => theme.color.accentText};
    text-decoration-color: ${({ theme }) => theme.color.accent};
    text-decoration-thickness: 2px;
    text-underline-offset: 3px;
  }

  :focus-visible {
    outline: 2px solid ${({ theme }) => theme.color.accent};
    outline-offset: 2px;
  }

  /* Text that open Folio comments point at (CSS Custom Highlight API). */
  ::highlight(folio-comment) {
    background-color: ${({ theme }) => theme.color.accentSoft};
    text-decoration: underline 2px ${({ theme }) => theme.color.accent};
  }

  /* Approved Folio glossary terms; hovering one shows its definition. */
  ::highlight(folio-glossary) {
    text-decoration: underline dotted 1px ${({ theme }) => theme.color.textMuted};
    text-underline-offset: 3px;
  }
`;
