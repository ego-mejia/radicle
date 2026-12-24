import styled from 'styled-components';

export const Hint = styled.p`
  position: fixed;
  bottom: ${({ theme }) => theme.space.xl};
  left: 50%;
  z-index: 60;
  margin: 0;
  padding: ${({ theme }) => `${theme.space.sm} ${theme.space.lg}`};
  transform: translateX(-50%);
  border: 1px solid ${({ theme }) => theme.color.accent};
  border-radius: ${({ theme }) => theme.radius.full};
  background: ${({ theme }) => theme.color.surface};
  color: ${({ theme }) => theme.color.text};
  font-size: ${({ theme }) => theme.fontSize.md};
  font-weight: 600;
  box-shadow: 0 8px 24px rgb(0 0 0 / 0.18);
  pointer-events: none;
`;
