import { describe, expect, it } from 'vitest';
import type { Skill } from '../../../services/api/skills';
import { skillState, slugify } from './status';

const skill = (extra: Partial<Skill>) =>
  ({ allowed: true, approved_version: null, latest: null, ...extra }) as Skill;

describe('skillState', () => {
  it('is review when the newest version waits for approval', () => {
    expect(
      skillState(
        skill({ approved_version: 1, latest: { status: 'in_review' } as Skill['latest'] }),
      ),
    ).toBe('review');
  });

  it('is off when no agent may load it, unless something waits for approval', () => {
    expect(skillState(skill({ approved_version: 2, allowed: false }))).toBe('off');
    const latest = { status: 'in_review' } as Skill['latest'];
    expect(skillState(skill({ allowed: false, latest }))).toBe('review');
  });

  it('is ok with an approved version and draft without one', () => {
    expect(skillState(skill({ approved_version: 2 }))).toBe('ok');
    expect(skillState(skill({}))).toBe('draft');
  });
});

describe('slugify', () => {
  it('drops accents and joins words with dashes', () => {
    expect(slugify('  Importar tickets de Jira — rápido! ')).toBe(
      'importar-tickets-de-jira-rapido',
    );
  });
});
