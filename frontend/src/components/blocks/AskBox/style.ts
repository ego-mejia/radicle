import styled, { css } from 'styled-components';

export const Box = styled.form<{ $floating: boolean }>`
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 6px 6px 14px;
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.lg};
  background: ${({ theme }) => theme.color.surface};

  &:focus-within {
    border-color: ${({ theme }) => theme.color.accent};
    box-shadow: 0 0 0 2px ${({ theme }) => theme.color.accentSoft};
  }

  ${({ $floating }) =>
    $floating &&
    css`
      position: absolute;
      z-index: 5;
      bottom: 12px;
      left: 50%;
      width: min(460px, calc(100% - 420px));
      min-width: 280px;
      transform: translateX(-50%);

      @media (max-width: 1240px) {
        bottom: 60px;
        left: 12px;
        width: min(460px, calc(100% - 200px));
        transform: none;
      }

      @media (max-width: 600px) {
        width: calc(100% - 24px);
      }
    `}

  > svg {
    flex: none;
    width: 17px;
    height: 17px;
    color: ${({ theme }) => theme.color.textMuted};
  }

  input {
    flex: 1;
    min-width: 0;
    height: 30px;
    border: 0;
    background: none;
    color: ${({ theme }) => theme.color.text};
    font: inherit;
    font-size: ${({ theme }) => theme.fontSize.md};
    outline: none;
  }

  input::placeholder {
    color: ${({ theme }) => theme.color.textMuted};
  }
`;

/** On a phone the icon is enough: the room goes to what you write. */
export const Wide = styled.span`
  @media (max-width: 600px) {
    display: none;
  }
`;
