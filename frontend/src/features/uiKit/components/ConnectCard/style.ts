import styled from 'styled-components';

export const Card = styled.section`
  display: grid;
  gap: ${({ theme }) => theme.space.md};
  min-width: 0;
  padding: ${({ theme }) => theme.space.lg};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.lg};
  background: ${({ theme }) => theme.color.surface};
  font-size: ${({ theme }) => theme.fontSize.md};
  line-height: 1.45;

  h2 {
    margin: 0;
    font-size: ${({ theme }) => theme.fontSize.xl};
  }

  p {
    margin: 0;
    color: ${({ theme }) => theme.color.textMuted};
  }

  ol {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: ${({ theme }) => theme.space.lg};
    min-width: 0;
    margin: 0;
    padding-left: 18px;
  }

  li > * {
    margin-top: ${({ theme }) => theme.space.sm};
  }

  li > a,
  li > button {
    display: flex;
    width: fit-content;
  }

  pre {
    margin-bottom: 0;
    padding: ${({ theme }) => theme.space.md};
    overflow-x: auto;
    border-radius: ${({ theme }) => theme.radius.md};
    background: ${({ theme }) => theme.color.surface2};
    font-family: ${({ theme }) => theme.fonts.mono};
    font-size: ${({ theme }) => theme.fontSize.xs};
    line-height: 1.55;
  }
`;
