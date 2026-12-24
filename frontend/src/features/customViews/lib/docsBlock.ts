/** What to paste in a Docs page to show a saved view there. */
export const docsBlock = ({ id, title }: { id: string; title: string }) =>
  `::view{id=${id} title="${title.replace(/["\\]/g, '')}"}`;
