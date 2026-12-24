import styled from 'styled-components';
import { Textarea } from '../../../../components/ui/Input';

export const Form = styled.form`
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: ${({ theme }) => theme.space.xl};

  @media (max-width: 720px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

export const Side = styled.div`
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: ${({ theme }) => theme.space.md};
  min-width: 0;
`;

export const Stage = styled.div`
  display: grid;
  align-items: center;
  height: 260px;
  overflow: auto;
  padding: ${({ theme }) => theme.space.md};
  border: 1px dashed ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.lg};
  background: ${({ theme }) => theme.color.bg};

  > * {
    min-width: 0;
  }
  > img {
    justify-self: center;
    max-width: 100%;
    max-height: 230px;
    object-fit: contain;
  }
  /* A diagram fits whole; the dialog keeps its size. */
  figure > [role='img'] svg {
    width: auto;
    max-height: 228px;
  }
`;

export const Empty = styled.p`
  margin: 0;
  color: ${({ theme }) => theme.color.textMuted};
  font-size: ${({ theme }) => theme.fontSize.md};
  text-align: center;
`;

export const Code = styled(Textarea)`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSize.sm};
`;

export const Hint = styled.p`
  margin: 0;
  color: ${({ theme }) => theme.color.textMuted};
  font-size: ${({ theme }) => theme.fontSize.md};
`;
