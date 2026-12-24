/** Opens Radi's chat from anywhere (⌘K, for one). The shell's Assistant listens. */
export const OPEN_RADI = 'gf:open-radi';

export function openRadi() {
  window.dispatchEvent(new Event(OPEN_RADI));
}
