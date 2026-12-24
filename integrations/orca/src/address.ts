/** Hosts where plain http stays inside this machine or the local network. */
function isLocal(host: string): boolean {
  if (host === 'localhost' || host === '[::1]' || /\.(localhost|local|test)$/.test(host)) {
    return true;
  }
  const part = /^(\d+)\.(\d+)\.\d+\.\d+$/.exec(host);
  if (!part) return false;
  const [a, b] = [Number(part[1]), Number(part[2])];
  return a === 127 || a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31);
}

/** The address Radicle answers at, or null when the token should not travel there: outside the
 * local network it needs https. */
export function parseAddress(text: string): string | null {
  const typed = text.trim();
  let url: URL;
  try {
    url = new URL(/^[a-z]+:\/\//i.test(typed) ? typed : `http://${typed}`);
  } catch {
    return null;
  }
  const safe = url.protocol === 'https:' || (url.protocol === 'http:' && isLocal(url.hostname));
  if (!safe || url.username || url.password) return null;
  return url.origin + url.pathname.replace(/\/+$/, '');
}
