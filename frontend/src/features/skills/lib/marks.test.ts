import { expect, it } from 'vitest';
import { marked } from './marks';

const hits = (text: string, words: string[]) =>
  marked(text, words)
    .filter((p) => p.hit)
    .map((p) => p.text);

it('marks the words that were looked for, whatever their accents or ending', () => {
  expect(hits('Reviews a pull request. REVIEW it.', ['review', 'pull'])).toEqual([
    'Reviews',
    'pull',
    'REVIEW',
  ]);
  expect(hits('Revisión del código', ['revision', 'codigo'])).toEqual(['Revisión', 'código']);
  expect(hits('A project, not a PR', ['pr'])).toEqual(['PR']);
  expect(
    marked('No words, here.', [])
      .map((p) => p.text)
      .join(''),
  ).toBe('No words, here.');
});
