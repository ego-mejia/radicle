import { useTranslation } from 'react-i18next';
import { Badge, TicketKey } from '../../ui/Badge';
import type { TreeNode } from '../types';
import * as S from './style';

function Node({ node }: { node: TreeNode }) {
  return (
    <S.Item>
      <S.Line>
        {node.key ? <TicketKey>{node.key}</TicketKey> : null}
        <span>{node.label}</span>
        {node.status ? <Badge>{node.status}</Badge> : null}
      </S.Line>
      {node.children?.length ? (
        <S.Children>
          {node.children.map((child, i) => (
            <Node key={i} node={child} />
          ))}
        </S.Children>
      ) : null}
    </S.Item>
  );
}

/** A hierarchy, like an epic and its tickets, up to four levels deep. */
export function Tree({ root }: { root: TreeNode }) {
  const { t } = useTranslation();
  return (
    <S.Root aria-label={t('blocks.tree.label')}>
      <Node node={root} />
    </S.Root>
  );
}
