import styled from 'styled-components';

export const Form = styled.form`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.space.lg};
`;

export const Options = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: ${({ theme }) => theme.space.sm};
`;

export const Option = styled.label`
  display: flex;
  gap: 10px;
  padding: 10px 12px;
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.md};
  cursor: pointer;

  &:has(input:checked) {
    border-color: ${({ theme }) => theme.color.accent};
    background: ${({ theme }) => theme.color.accentSoft};
  }

  &:focus-within {
    box-shadow: 0 0 0 2px ${({ theme }) => theme.color.accentSoft};
  }

  input {
    flex: none;
    margin: 3px 0 0;
    accent-color: ${({ theme }) => theme.color.text};
  }

  b,
  small {
    display: block;
  }

  b {
    font-size: ${({ theme }) => theme.fontSize.md};
  }

  small {
    color: ${({ theme }) => theme.color.textMuted};
    font-size: ${({ theme }) => theme.fontSize.sm};
    line-height: 1.4;
  }
`;
