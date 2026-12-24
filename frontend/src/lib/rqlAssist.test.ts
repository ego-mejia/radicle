import { describe, expect, it } from 'vitest';
import type { SearchFields } from '../services/api/types';
import { suggest } from './rqlAssist';

const META: SearchFields = {
  fields: [],
  sort_fields: [],
  functions: [],
  keywords: [],
  values: {
    project: 'PA',
    statuses: [],
    areas: [],
    milestones: [],
    handles: ['luis'],
    tags: [],
    tag_descriptions: {},
    custom_fields: [
      {
        name: 'cf.environment',
        type: 'select',
        operators: ['=', '!='],
        supports_in: true,
        supports_empty: true,
        description: 'Environment',
        values: ['prod', 'dev'],
      },
      {
        name: 'cf.owner',
        type: 'user',
        operators: ['=', '!='],
        supports_in: true,
        supports_empty: true,
        description: 'Owner',
        values: [],
      },
    ],
  },
};

describe('suggest with custom fields', () => {
  it('suggests cf fields, their operators and option values', () => {
    expect(suggest('cf.e', META).items.map((s) => s.label)).toEqual(['cf.environment']);
    expect(suggest('cf.environment ', META).items.map((s) => s.label)).toContain('IN');
    expect(suggest('cf.environment = ', META).items.map((s) => s.label)).toEqual(['prod', 'dev']);
    expect(suggest('cf.owner = ', META).items.map((s) => s.label)).toEqual([
      'currentUser()',
      'luis',
    ]);
  });
});

describe('suggest tags', () => {
  const tagField = {
    name: 'tag',
    type: 'text',
    operators: ['=', '!='],
    supports_in: true,
    supports_empty: false,
    description: 'Also #tag',
    values: [],
  };
  const tagged: SearchFields = {
    ...META,
    fields: [tagField],
    values: {
      ...META.values!,
      tags: ['quick-fix', 'legacy'],
      tag_descriptions: { 'quick-fix': 'Small fix' },
    },
  };

  it('says what each catalog tag means, also after #', () => {
    expect(suggest('tag = ', tagged).items.map((s) => [s.label, s.detail])).toEqual([
      ['quick-fix', 'Small fix'],
      ['legacy', undefined],
    ]);
    expect(suggest('area = Docs AND #qu', tagged).items).toEqual([
      { label: '#quick-fix', insert: '#quick-fix ', detail: 'Small fix' },
    ]);
  });
});
