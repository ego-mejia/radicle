import styled from 'styled-components';

export const Flow = styled.ol`
  display: flex;
  align-items: stretch;
  gap: ${({ theme }) => theme.space.lg};
  margin: 0;
  padding: 0;
  list-style: none;
  overflow-x: auto;

  & > li {
    position: relative;
    flex: 1 0 110px;
  }

  /* The arrow to the next part. */
  & > li + li::before {
    content: '→';
    position: absolute;
    top: 50%;
    left: -14px;
    transform: translateY(-50%);
    color: ${({ theme }) => theme.color.textMuted};
  }

  @media (max-width: 480px) {
    flex-direction: column;

    & > li {
      flex-basis: auto;
    }

    & > li + li::before {
      content: '↓';
      top: -16px;
      left: 12px;
      transform: none;
    }
  }
`;

export const End = styled.li<{ $out?: boolean }>`
  display: grid;
  align-content: center;
  gap: 2px;
  padding: ${({ theme }) => theme.space.sm} ${({ theme }) => theme.space.md};
  border: 1.5px solid ${({ theme, $out }) => ($out ? theme.color.accent : theme.color.info)};
  border-radius: ${({ theme }) => theme.radius.md};
  color: ${({ theme }) => theme.color.text};
  font-size: ${({ theme }) => theme.fontSize.md};
  font-weight: 600;
`;

export const Step = styled.li`
  display: grid;
  grid-template-columns: auto 1fr;
  align-content: center;
  gap: 2px ${({ theme }) => theme.space.sm};
  color: ${({ theme }) => theme.color.text};
  font-size: ${({ theme }) => theme.fontSize.md};

  & > :last-child:not(:nth-child(2)) {
    grid-column: 2;
  }
`;

export const Dot = styled.span`
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border: 1.5px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.full};
  color: ${({ theme }) => theme.color.textMuted};
  font-size: ${({ theme }) => theme.fontSize.xs};
`;

export const Small = styled.span`
  color: ${({ theme }) => theme.color.textMuted};
  font-size: ${({ theme }) => theme.fontSize.xs};
  font-weight: 400;
`;
