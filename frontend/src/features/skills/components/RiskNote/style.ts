import styled from 'styled-components';

export const Risk = styled.details`
  min-width: 0;

  summary {
    width: fit-content;
    border-radius: ${({ theme }) => theme.radius.full};
    list-style: none;
    cursor: pointer;
  }

  summary::-webkit-details-marker {
    display: none;
  }

  summary:focus-visible {
    outline: 2px solid ${({ theme }) => theme.color.accent};
    outline-offset: 2px;
  }

  ul {
    margin: 6px 0 0;
    padding-left: 18px;
    color: ${({ theme }) => theme.color.textMuted};
    font-size: ${({ theme }) => theme.fontSize.sm};
  }
`;
