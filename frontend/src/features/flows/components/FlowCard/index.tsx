import { createLink } from '@tanstack/react-router';
import { Workflow } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../../../../components/ui/Badge';
import { relativeTime } from '../../../../lib/format';
import type { Flow } from '../../../../services/api/flows';
import * as S from './style';

const CardLink = createLink(S.Card);

/** A flow in the list: the version tickets follow, and a draft that waits to be published. */
export function FlowCard({ flow, project }: { flow: Flow; project?: string }) {
  const { t } = useTranslation();
  const draft = flow.latest?.status === 'draft' ? flow.latest.number : null;
  return (
    <CardLink to="/flows/$slug" params={{ slug: flow.slug }} search={{ project }}>
      <S.Head>
        <S.Icon aria-hidden>
          <Workflow />
        </S.Icon>
        <div>
          <b>{flow.name}</b>
          <code>{flow.slug}</code>
        </div>
      </S.Head>
      {flow.description && <S.Text>{flow.description}</S.Text>}
      <S.Row>
        <Badge tone={flow.published_version ? 'accent' : 'neutral'}>
          {flow.published_version
            ? t('flows.list.published', { number: flow.published_version })
            : t('flows.list.unpublished')}
        </Badge>
        {draft && <Badge>{t('flows.list.draft', { number: draft })}</Badge>}
        <small>{relativeTime(flow.updated_at)}</small>
      </S.Row>
    </CardLink>
  );
}
