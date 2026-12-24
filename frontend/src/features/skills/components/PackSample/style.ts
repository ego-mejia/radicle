import styled, { css } from 'styled-components';

const label = css`
  small {
    display: block;
    margin-bottom: 6px;
    color: ${({ theme }) => theme.color.textMuted};
    font-size: ${({ theme }) => theme.fontSize.sm};
    font-weight: 600;
  }

  p {
    margin: 0;
    white-space: pre-line;
  }
`;

export const Ask = styled.div`
  padding: ${({ theme }) => `${theme.space.md} 14px`};
  border-radius: ${({ theme }) => theme.radius.lg};
  background: ${({ theme }) => theme.color.surface2};
  ${label}
`;

export const Sides = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: ${({ theme }) => theme.space.md};

  @media (max-width: 640px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

export const Side = styled.section<{ $good?: boolean }>`
  min-width: 0;
  padding: 14px;
  border: ${({ $good, theme }) =>
    $good ? `2px solid ${theme.color.accentFill}` : `1px solid ${theme.color.border}`};
  border-radius: ${({ theme }) => theme.radius.lg};
  ${label}

  p + p {
    margin-top: ${({ theme }) => theme.space.sm};
    color: ${({ theme }) => theme.color.textMuted};
  }
`;

export const Text = styled.p<{ $code?: boolean }>`
  && {
    ${({ $code, theme }) =>
      $code &&
      css`
        padding: 10px 12px;
        border-radius: ${theme.radius.md};
        background: ${theme.color.surface2};
        font-family: ${theme.fonts.mono};
        font-size: ${theme.fontSize.sm};
        white-space: pre;
        overflow-x: auto;
      `}
  }
`;

export const Fine = styled.p`
  margin: 0;
  color: ${({ theme }) => theme.color.textMuted};
  font-size: ${({ theme }) => theme.fontSize.sm};
`;
