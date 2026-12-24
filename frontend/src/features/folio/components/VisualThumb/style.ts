import styled from 'styled-components';

/** An HTML visual at half size, from its top: enough to recognize it. */
export const Page = styled.span`
  display: block;
  align-self: start;
  width: 200%;
  max-width: none !important;
  transform: scale(0.5);
  transform-origin: top center;
`;

export const Chart = styled.span`
  display: block;
  width: 100%;
  padding: 8px;
`;
