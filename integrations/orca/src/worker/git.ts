import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

/** Git, only to read. */

const run = promisify(execFile);

export type Git = (...args: string[]) => Promise<string>;

/** Read only: no locks, no network, and none of the programs that settings add to a diff. */
export const gitIn =
  (folder: string): Git =>
  async (...args) => {
    const safe = ['-c', 'core.fsmonitor=false', '-c', 'log.showSignature=false'];
    const { stdout } = await run('git', ['-C', folder, ...safe, ...args], {
      timeout: 10_000,
      maxBuffer: 32 * 1024 * 1024,
      env: { ...process.env, GIT_OPTIONAL_LOCKS: '0', GIT_NO_LAZY_FETCH: '1', LC_ALL: 'C' },
    });
    return stdout;
  };

export type Lines = { added: number; removed: number };

export const lines = (text: string): string[] => text.split('\n').filter(Boolean);
/** For what may not be there. */
export const quiet = (work: Promise<string>): Promise<string> => work.catch(() => '');

/** `2 files changed, 5 insertions(+), 1 deletion(-)` */
export function linesOf(stat: string): Lines {
  const count = (word: string) => Number(new RegExp(`(\\d+) ${word}`).exec(stat)?.[1] ?? 0);
  return { added: count('insertion'), removed: count('deletion') };
}
