import { Link } from '@tanstack/react-router';
import { Check, Download, Plus, Puzzle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../../../../../../components/ui/Badge';
import { Button } from '../../../../../../components/ui/Button';
import type { Agent } from '../../../../../../services/api/agents';
import type { SkillMatch } from '../../../../../../services/api/skillSearch';
import { marked } from '../../../../lib/marks';
import { KindIcon } from '../../../KindIcon';
import { RiskNote } from '../../../RiskNote';
import { Icon } from '../../../SkillCard/style';
import * as S from './style';

function Marked({ text, words }: { text: string; words: string[] }) {
  return marked(text, words).map((p, i) => (p.hit ? <mark key={i}>{p.text}</mark> : p.text));
}

type Props = {
  match: SkillMatch;
  agent?: Agent;
  admin: boolean;
  busy: boolean;
  /** Installs it or gives it to the agent; missing while it can't. */
  onTake?: () => void;
};

/** One skill that was found: what it does, why it is here and how to have it. */
export function MatchRow({ match, agent, admin, busy, onTake }: Props) {
  const { t } = useTranslation();
  const { installed, words, description, why } = match;
  const name = agent?.display_name;
  const loaded = Boolean(agent && match.agents.includes(agent.handle));
  // What it says of itself is already on the row: only a reason from further inside is quoted.
  const inside = words.length > 0 && !why.includes(description.slice(0, 60));
  const verb = installed ? 'give' : agent ? 'installAndGive' : 'install';
  return (
    <S.Row>
      <Icon>{match.kind ? <KindIcon kind={match.kind} /> : <Puzzle aria-hidden />}</Icon>
      <S.What>
        <S.Name>
          {installed ? (
            <Link to="/skills/$slug" params={{ slug: match.slug }}>
              <Marked text={match.slug} words={words} />
            </Link>
          ) : (
            <Link to="/skills" search={{ tab: 'packs', pack: match.pack ?? undefined }}>
              <Marked text={match.slug} words={words} />
            </Link>
          )}
          {match.pack_name && <Badge>{match.pack_name}</Badge>}
          {installed && !match.allowed && <Badge tone="warning">{t('agents.skills.off')}</Badge>}
        </S.Name>
        {description && (
          <p>
            <Marked text={description} words={words} />
          </p>
        )}
        {inside && (
          <small>
            {t('skills.similar.says')} <Marked text={why} words={words} />
          </small>
        )}
        {match.risk && <RiskNote skill={{ risk: match.risk, found: match.found }} />}
      </S.What>
      {loaded ? (
        <Badge tone="accent">
          <Check aria-hidden size={12} />
          {t('skills.assign', { name })}
        </Badge>
      ) : (
        admin &&
        (agent || !installed) && (
          <Button size="sm" disabled={!onTake} onClick={onTake}>
            {installed ? <Plus aria-hidden /> : <Download aria-hidden />}
            {busy && !installed
              ? t('skills.packs.downloading')
              : t(`skills.similar.${verb}`, { name })}
          </Button>
        )
      )}
    </S.Row>
  );
}
