import styled from 'styled-components';

export const Switch = styled.label`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.space.md};
  cursor: pointer;

  > span {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  input {
    flex: none;
    position: relative;
    width: 36px;
    height: 20px;
    margin: 0;
    border-radius: ${({ theme }) => theme.radius.full};
    background: ${({ theme }) => theme.color.catTodo};
    appearance: none;
    cursor: pointer;
    transition: background 0.12s;
  }

  input::after {
    content: '';
    position: absolute;
    top: 2px;
    left: 2px;
    width: 16px;
    height: 16px;
    border-radius: 50%;
    background: #fff;
    transition: transform 0.12s;
  }

  input:checked {
    background: ${({ theme }) => theme.color.accentFill};
  }

  input:checked::after {
    background: ${({ theme }) => theme.color.onAccent};
    transform: translateX(16px);
  }

  input:focus-visible {
    outline: 2px solid ${({ theme }) => theme.color.text};
    outline-offset: 2px;
  }

  @media (prefers-reduced-motion: reduce) {
    input,
    input::after {
      transition: none;
    }
  }
`;

export const Open = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.space.sm};
  margin-top: ${({ theme }) => theme.space.md};
`;

export const Url = styled.span`
  flex: 1 1 200px;

  input {
    font-family: ${({ theme }) => theme.fonts.mono};
    font-size: ${({ theme }) => theme.fontSize.sm};
  }
`;
