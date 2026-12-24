import styled from 'styled-components';

export const Card = styled.section`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.space.sm};
  padding: ${({ theme }) => theme.space.md};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.md};
  background: ${({ theme }) => theme.color.surface2};

  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
`;

export const Form = styled.form`
  display: flex;
  gap: ${({ theme }) => theme.space.sm};

  input {
    flex: 1;
  }
`;

export const Hits = styled.ol`
  margin: 0;
  padding-left: ${({ theme }) => theme.space.lg};
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.space.xs};
  font-size: ${({ theme }) => theme.fontSize.md};

  small {
    display: block;
    color: ${({ theme }) => theme.color.textMuted};
  }
`;

export const Score = styled.span`
  margin-left: ${({ theme }) => theme.space.sm};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSize.sm};
  color: ${({ theme }) => theme.color.textMuted};
`;
