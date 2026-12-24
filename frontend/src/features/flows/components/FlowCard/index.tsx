import { Link } from '@tanstack/react-router';
import { Copy, Play, Workflow } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../../../../components/ui/Badge';
import { Button } from '../../../../components/ui/Button';
import { relativeTime } from '../../../../lib/format';
import type { Flow } from '../../../../services/api/flows';
import { useCopyTargets } from '../../hooks/useCopyTargets';
import { CopyFlow } from '../CopyFlow';
import { UseFlow } from '../UseFlow';
import * as S from './style';

/** A flow in the list: the version tickets follow, a draft that waits to be published, and
 * what you do most with it: use it with a ticket or start another from it. */
export function FlowCard({ flow, project }: { flow: Flow; project?: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<'use' | 'copy' | null>(null);
  const targets = useCopyTargets();
  const draft = flow.latest?.status === 'draft' ? flow.latest.number : null;
  return (
    <S.Card>
      <S.Head>
        <S.Icon aria-hidden>
          <Workflow />
        </S.Icon>
        <div>
          <b>
            <Link to="/flows/$slug" params={{ slug: flow.slug }} search={{ project }}>
              {flow.name}
            </Link>
          </b>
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
      {(flow.published_version != null || targets.length > 0) && (
        <S.Actions>
          {flow.published_version != null && (
            <Button size="sm" onClick={() => setOpen('use')}>
              <Play aria-hidden />
              {t('flows.list.use')}
            </Button>
          )}
          {targets.length > 0 && (
            <Button size="sm" variant="ghost" onClick={() => setOpen('copy')}>
              <Copy aria-hidden />
              {t('flows.copy.button')}
            </Button>
          )}
        </S.Actions>
      )}
      {open === 'use' && <UseFlow flow={flow} project={project} onClose={() => setOpen(null)} />}
      {open === 'copy' && (
        <CopyFlow
          flow={flow}
          project={project}
          targets={targets}
          template={false}
          onClose={() => setOpen(null)}
        />
      )}
    </S.Card>
  );
}
