import type { OrcaWorkerApi } from 'orca/worker';
import type { Answer, Approval } from '../protocol';
import { setLocale, t } from '../ui/i18n';

const EVERY_MS = 60_000;
const SOON_MS = 2_000;

type Waiting = Answer<Approval[]>;

/** How many things wait for a yes, in Orca's status bar. With none, or without Radicle, nothing. */
export function watchApprovals(
  { host, storage, commands, log }: Pick<OrcaWorkerApi, 'host' | 'storage' | 'commands' | 'log'>,
  ask: () => Promise<Waiting>,
) {
  /** The pages keep Orca's language here: the worker has no other way to know it. */
  const speak = async () => setLocale(String((await storage.get('locale')) ?? 'en'));

  async function write(waiting: Waiting | null): Promise<void> {
    await speak();
    const count = waiting?.ok ? waiting.data.length : 0;
    const text = t('approvals.waiting', { count });
    await host.call('statusBar.update', {
      id: 'approvals',
      visible: count > 0,
      text,
      tooltip: `Radicle: ${text}`,
    });
  }
  /** Writes what is already known and hands it back. The status bar never stops an answer. */
  function show<T extends Waiting | null>(waiting: T): T {
    write(waiting).catch((error: unknown) => log(`status bar: ${String(error)}`));
    return waiting;
  }
  const check = async () => void show(await ask().catch(() => null));

  commands.register('approvals', async () => {
    const waiting = show(await ask());
    await speak();
    if (!waiting.ok || !waiting.data.length) return t('approvals.empty');
    const titles = waiting.data.map(({ title }) => title).join(', ');
    return `${t('approvals.waiting', { count: waiting.data.length })}: ${titles}. ${t('approvals.where')}`;
  });

  show(null);
  const soon = () => void setTimeout(() => void check(), SOON_MS).unref();
  setInterval(() => void check(), EVERY_MS).unref();
  soon();
  return { show, soon };
}
