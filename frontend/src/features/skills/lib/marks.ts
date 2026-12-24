const plain = (word: string) => word.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();

/** The same word or the same start, as the server compares them: review, reviews. */
function like(a: string, b: string) {
  const [short, long] = a.length < b.length ? [a, b] : [b, a];
  return short === long || (short.length >= 4 && long.startsWith(short));
}

/** A text in pieces, saying which ones are the words that were looked for. */
export function marked(text: string, words: string[]): { text: string; hit: boolean }[] {
  return text
    .split(/([\p{L}\p{N}]+)/u)
    .filter(Boolean)
    .map((piece) => ({ text: piece, hit: words.some((word) => like(word, plain(piece))) }));
}
