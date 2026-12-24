import { describe, expect, it } from 'vitest';
import { frontmatter } from './frontmatter';
import { skillState, slugify } from './status';
import type { Skill } from '../../../services/api/skills';

describe('skills helpers', () => {
  it('reads the frontmatter of SKILL.md', () => {
    const md = '---\nname: import-jira\ndescription: Imports a CSV: fast.\n---\n# Import';
    expect(frontmatter(md)).toEqual({
      fields: { name: 'import-jira', description: 'Imports a CSV: fast.' },
      body: '# Import',
    });
    expect(frontmatter('# No front')).toEqual({ fields: {}, body: '# No front' });
  });

  it('tells the state of a skill from its versions', () => {
    const skill = (approved: number | null, latest: string) =>
      ({ allowed: true, approved_version: approved, latest: { status: latest } }) as Skill;
    expect(skillState(skill(2, 'in_review'))).toBe('review');
    expect(skillState(skill(2, 'draft'))).toBe('ok');
    expect(skillState(skill(null, 'draft'))).toBe('draft');
  });

  it('makes a slug from a name', () => {
    expect(slugify('Importar desde Jira!')).toBe('importar-desde-jira');
    expect(slugify('  Diagramas en SVG ')).toBe('diagramas-en-svg');
  });
});
