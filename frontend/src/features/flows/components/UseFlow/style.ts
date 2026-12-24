import styled from 'styled-components';

export { Form } from '../CopyFlow/style';

export const Steps = styled.section`
  display: flex;
  flex-direction: column;
  gap: 6px;

  h3 {
    margin: 0;
    font-size: ${({ theme }) => theme.fontSize.md};
    font-weight: 650;
  }
`;

export const Step = styled.details`
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.md};

  summary {
    display: flex;
    align-items: center;
    gap: ${({ theme }) => theme.space.sm};
    padding: 7px 10px;
    list-style: none;
    cursor: pointer;
  }

  summary::-webkit-details-marker {
    display: none;
  }

  summary > svg {
    flex: none;
    width: 14px;
    height: 14px;
    color: ${({ theme }) => theme.color.textMuted};
    transition: transform 0.12s;
  }

  &[open] > summary > svg {
    transform: rotate(90deg);
  }

  summary b {
    flex: 1;
    min-width: 0;
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  summary small {
    color: ${({ theme }) => theme.color.textMuted};
    font-size: ${({ theme }) => theme.fontSize.sm};
  }

  @media (prefers-reduced-motion: reduce) {
    summary > svg {
      transition: none;
    }
  }
`;
