import styled from 'styled-components';

export const Wrap = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: ${({ theme }) => theme.space.md};
  /* Radi stands over the end of the page. */
  padding-bottom: 72px;
`;

export const Page = styled.article`
  padding: ${({ theme }) => theme.space.lg} ${({ theme }) => theme.space.xl};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.lg};
  background: ${({ theme }) => theme.color.surface};

  /* Text at a comfortable width; the waves and tables use it all. */
  :is(p, ul, ol, blockquote) {
    max-width: 78ch;
  }

  @media (max-width: 640px) {
    padding: ${({ theme }) => theme.space.md};
  }
`;

export const Muted = styled.p`
  margin: 0;
  color: ${({ theme }) => theme.color.textMuted};
`;
