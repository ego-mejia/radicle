const MOST = 10;

/** `Gráficas, puertos de red` as the tags the server keeps: no accents, no spaces. */
export function tagsFrom(text: string): string[] {
  const tags = text.split(',').map((tag) =>
    tag
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim()
      .replace(/\s+/g, '-')
      .replace(/[^a-z0-9_-]/g, '')
      .replace(/^[_-]+/, '')
      .slice(0, 50),
  );
  return [...new Set(tags.filter(Boolean))].slice(0, MOST);
}
