import styled, { keyframes } from 'styled-components';

const turn = keyframes`
  to {
    transform: rotate(360deg);
  }
`;

export const Box = styled.section`
  display: flex;
  align-items: flex-start;
  gap: ${({ theme }) => theme.space.md};
  padding: ${({ theme }) => theme.space.lg};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.lg};
  background: ${({ theme }) => theme.color.surface};

  > svg {
    flex-shrink: 0;
    margin-top: 1px;
    color: ${({ theme }) => theme.color.textMuted};
  }

  > .turn {
    animation: ${turn} 1.6s linear infinite;
  }

  > div {
    flex: 1;
    min-width: 0;
  }

  b {
    font-variant-numeric: tabular-nums;
  }

  p {
    margin: ${({ theme }) => theme.space.xs} 0 0;
    color: ${({ theme }) => theme.color.textMuted};
    font-size: ${({ theme }) => theme.fontSize.md};
    overflow-wrap: anywhere;
  }

  @media (max-width: 560px) {
    flex-wrap: wrap;

    > button {
      margin-left: 30px;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    > .turn {
      animation: none;
    }
  }
`;

export const Track = styled.div`
  height: 6px;
  margin: ${({ theme }) => theme.space.sm} 0;
  border-radius: ${({ theme }) => theme.radius.full};
  background: ${({ theme }) => theme.color.surface2};
  overflow: hidden;

  i {
    display: block;
    height: 100%;
    border-radius: inherit;
    background: ${({ theme }) => theme.color.accentFill};
    transition: width 0.4s;
  }

  @media (prefers-reduced-motion: reduce) {
    i {
      transition: none;
    }
  }
`;
