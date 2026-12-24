import { describe, expect, it } from 'vitest';
import { githubSearch } from './search';
import { looksLikeToken, tokenUrl } from './tokenUrl';

describe('tokenUrl', () => {
  it('opens GitHub with only the permissions Radicle uses', () => {
    const url = new URL(tokenUrl('github.com', 'monica/shop', 'PA'));
    expect(url.origin + url.pathname).toBe(
      'https://github.com/settings/personal-access-tokens/new',
    );
    expect(Object.fromEntries(url.searchParams)).toEqual({
      name: 'Radicle PA',
      description: 'Radicle reads the issues, pull requests and branches of monica/shop',
      target_name: 'monica',
      expires_in: '90',
      issues: 'write',
      pull_requests: 'read',
      contents: 'read',
      actions: 'read',
      statuses: 'read',
    });
  });

  it('asks to write code only when it was chosen', () => {
    const { searchParams } = new URL(tokenUrl('github.com', 'monica/shop', 'PA', true));
    expect(searchParams.get('contents')).toBe('write');
    expect(searchParams.get('pull_requests')).toBe('write');
    expect(searchParams.get('actions')).toBe('read');
  });

  it('tells a token from other text', () => {
    expect(looksLikeToken(`github_pat_${'a'.repeat(30)}`)).toBe(true);
    expect(looksLikeToken('monica/shop')).toBe(false);
    expect(looksLikeToken(`Bearer github_pat_${'a'.repeat(30)}`)).toBe(false);
  });
});

describe('githubSearch', () => {
  it('keeps the filters it knows', () => {
    expect(githubSearch({ repo: 'shop', kind: 'pr', state: 'merged', linked: 'no' })).toEqual({
      repo: 'shop',
      kind: 'pr',
      state: 'merged',
      linked: 'no',
    });
    expect(githubSearch({ repo: 3, kind: 'x', state: ['open'], linked: true })).toEqual({});
  });
});
