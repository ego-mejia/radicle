import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import en from '../../../i18n/locales/en.json';
import es from '../../../i18n/locales/es.json';
import type { PackSkill, SkillPack } from '../../../services/api/skillPacks';
import { commitUrl, doubtsOf, inLanguage, KINDS, kindsOf, packPicture, SAMPLES } from './packs';

// The catalog the backend serves. Read, not imported: the frontend builds without that folder.
const file = resolve(
  import.meta.dirname,
  '../../../../../backend/radicle/docket/core/skill_packs.json',
);
type Skill = { slug: string; found?: string[] };
const catalog = JSON.parse(readFileSync(file, 'utf8')) as {
  packs: { id: string; skills: Skill[] }[];
};

describe('skill packages', () => {
  it('has a picture and an example, in both languages, for every package', () => {
    for (const pack of catalog.packs) {
      expect(packPicture({ id: pack.id, link: null }), pack.id).toBeTruthy();
      expect(
        pack.skills.map((s) => s.slug),
        pack.id,
      ).toContain(SAMPLES[pack.id]?.skill);
      for (const { skills } of [en, es]) {
        const text = (skills.packs.sample.text as Record<string, Record<string, string>>)[pack.id];
        expect(Object.keys(text ?? {}), pack.id).toEqual(
          expect.arrayContaining(['ask', 'without', 'with']),
        );
        expect('why' in (text ?? {}), pack.id).toBe(SAMPLES[pack.id]?.look === 'code');
      }
    }
  });

  it('names every kind of finding of the review', () => {
    const found = new Set(catalog.packs.flatMap((p) => p.skills.flatMap((s) => s.found ?? [])));
    for (const { skills } of [en, es])
      expect(Object.keys(skills.packs.found)).toEqual(expect.arrayContaining([...found]));
  });

  it('counts the kinds in a fixed order and falls back to English', () => {
    const one = (kind: string) => ({ slug: kind, kind, files: 1, risk: 'low', found: [] });
    expect(kindsOf([one('security'), one('code'), one('security')])).toEqual([
      { kind: 'code', count: 1 },
      { kind: 'security', count: 2 },
    ]);
    expect(KINDS).toHaveLength(6);
    expect(inLanguage({ en: 'Hi', es: 'Hola' }, 'es-MX')).toBe('Hola');
    expect(inLanguage({ en: 'Hi' }, 'fr')).toBe('Hi');
    expect(inLanguage(null)).toBe('');
  });

  it('doubts only what came with a link and nobody can vouch for', () => {
    const skill = (risk: string) => ({ slug: risk, risk, found: [] }) as unknown as PackSkill;
    const link = { folder: 'skills', picture: false };
    const pack = { id: 'x', repo: 'monica/tools', commit: 'abc', license: null, link } as SkillPack;
    expect(doubtsOf({ ...pack, link: null }, [skill('high')])).toEqual([]);
    expect(doubtsOf({ ...pack, license: 'MIT' }, [skill('low')])).toEqual([]);
    expect(doubtsOf(pack, [skill('unknown'), skill('medium')])).toEqual([
      'license',
      'unreviewed',
      'findings',
    ]);
    expect(commitUrl(pack)).toBe('https://github.com/monica/tools/tree/abc/skills');
    expect(commitUrl({ ...pack, commit: '' })).toBe('https://github.com/monica/tools');
    expect(packPicture(pack)).toBeUndefined();
    expect(packPicture({ ...pack, link: { ...link, picture: true } } as SkillPack)).toBe(
      '/api/v1/skill-packs/x/picture',
    );
  });
});
