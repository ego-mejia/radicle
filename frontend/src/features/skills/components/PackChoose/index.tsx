import { Download } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../components/ui/Button';
import { useMe } from '../../../../hooks/useMe';
import type { SkillPackDetail } from '../../../../services/api/skillPacks';
import { usePackActions } from '../../hooks/usePackActions';
import { doubtsOf, type Kind } from '../../lib/packs';
import { KindFilter } from '../KindFilter';
import { KindIcon } from '../KindIcon';
import { PackAsk } from '../PackAsk';
import { RiskNote } from '../RiskNote';
import * as S from './style';

/** The skills of a package that aren't here, to choose which ones to install. */
export function PackChoose({ pack }: { pack: SkillPackDetail }) {
  const { t } = useTranslation();
  const me = useMe();
  const { install } = usePackActions(pack);
  const here = new Set(pack.here.map((s) => s.pack_slug));
  const left = pack.skills.filter((s) => !here.has(s.slug));
  const [kind, setKind] = useState<Kind | null>(null);
  const [asking, setAsking] = useState(false);
  const [chosen, setChosen] = useState(
    () => new Set(pack.installed ? [] : left.map((s) => s.slug)),
  );
  const shown = left.filter((s) => !kind || s.kind === kind);
  const all = shown.every((s) => chosen.has(s.slug));
  const set = (slugs: string[], on: boolean) =>
    setChosen((was) => {
      const next = new Set(was);
      for (const slug of slugs)
        if (on) next.add(slug);
        else next.delete(slug);
      return next;
    });
  const picked = left.filter((s) => chosen.has(s.slug));
  const go = (accept?: boolean) =>
    install.mutate({
      skills: picked.length === left.length ? undefined : picked.map((s) => s.slug),
      accept,
    });
  if (!left.length) return null;

  return (
    <S.Choose aria-label={t('skills.packs.choose.title')}>
      <S.Bar>
        <h2>{t(pack.installed ? 'skills.packs.choose.left' : 'skills.packs.choose.title')}</h2>
        <KindFilter skills={left} value={kind} onChange={setKind} />
        {me.is_instance_admin && (
          <>
            <S.All>
              <input
                type="checkbox"
                checked={all}
                onChange={(e) =>
                  set(
                    shown.map((s) => s.slug),
                    e.target.checked,
                  )
                }
              />
              {t('skills.packs.choose.all')}
            </S.All>
            <Button
              variant="primary"
              disabled={!chosen.size || install.isPending}
              onClick={() => (doubtsOf(pack, picked).length ? setAsking(true) : go())}
            >
              <Download aria-hidden />
              {install.isPending
                ? t('skills.packs.downloading')
                : t('skills.packs.choose.install', { count: chosen.size })}
            </Button>
          </>
        )}
      </S.Bar>
      <S.Grid>
        {shown.map((skill) => (
          <S.Item key={skill.slug} $on={chosen.has(skill.slug)}>
            <label>
              {me.is_instance_admin && (
                <input
                  type="checkbox"
                  checked={chosen.has(skill.slug)}
                  onChange={(e) => set([skill.slug], e.target.checked)}
                />
              )}
              <KindIcon kind={skill.kind} />
              <code>{skill.slug}</code>
            </label>
            <small>{t('skills.packs.files', { count: skill.files })}</small>
            <p title={skill.description}>{skill.description}</p>
            <RiskNote skill={skill} />
          </S.Item>
        ))}
      </S.Grid>
      <PackAsk
        pack={pack}
        skills={picked}
        open={asking}
        onCancel={() => setAsking(false)}
        onConfirm={() => {
          setAsking(false);
          go(true);
        }}
      />
    </S.Choose>
  );
}
