/** A repo's name from its URL: https://github.com/owner/app.git gives app. */
export function nameFromUrl(url: string) {
  const last = url.trim().replace(/\/+$/, '').split(/[/:]/).pop() ?? '';
  return last.replace(/\.git$/, '');
}
