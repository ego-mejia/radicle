import { Link } from '@tanstack/react-router';
import styled from 'styled-components';
import { Card as BaseCard, Grid as BaseGrid, Stage as BaseStage } from '../UiCatalog/style';

export { Chip, Chips, Wrap } from '../UiCatalog/style';

export const Grid = styled(BaseGrid)`
  > li {
    display: flex;
  }
`;

export const Card = styled(BaseCard)`
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
` as typeof Link;

// VisualThumb draws for a stage of its own height; here there is room for a bigger one.
export const Stage = styled(BaseStage)`
  justify-items: center;
  color: ${({ theme }) => theme.color.textMuted};

  > * {
    max-width: 100%;
  }
  > img {
    width: 100%;
    height: 148px;
    object-fit: contain;
  }
  figure,
  figure > * {
    width: 100%;
    margin: 0;
  }
  figure svg {
    display: block;
    width: auto;
    max-width: 100%;
    height: auto;
    max-height: 148px;
    margin: 0 auto;
  }
  > .lucide {
    width: 32px;
    height: 32px;
  }
`;

export const Text = styled.div`
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  padding: ${({ theme }) => `${theme.space.md} ${theme.space.lg}`};
`;

export const Says = styled.span`
  display: -webkit-box;
  overflow: hidden;
  color: ${({ theme }) => theme.color.textMuted};
  font-size: ${({ theme }) => theme.fontSize.md};
  line-height: 1.4;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
`;

export const Meta = styled.span`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.space.sm};
  min-width: 0;
  margin-top: auto;
  padding-top: 4px;
  color: ${({ theme }) => theme.color.textMuted};
  font-size: ${({ theme }) => theme.fontSize.sm};
  font-variant-numeric: tabular-nums;
`;

export const Kind = styled.span`
  flex: none;
  padding: 1px 8px;
  border-radius: ${({ theme }) => theme.radius.full};
  background: ${({ theme }) => theme.color.surface2};
  color: ${({ theme }) => theme.color.text};
`;

export const Where = styled.span`
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

export const More = styled.p`
  margin: 0;
  color: ${({ theme }) => theme.color.textMuted};
  font-size: ${({ theme }) => theme.fontSize.md};
`;
