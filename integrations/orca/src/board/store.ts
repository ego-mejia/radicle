import type { JsonValue, StorageApi } from 'orca';
import { readBoard, type Source, type View } from './model';

const KEY = 'board';
const OPEN = 'board.open';
/** A request to open a view that nobody answered in this time is not for this tab. */
const FRESH_MS = 15_000;

export type Board = {
  views: () => View[] | undefined;
  /** Changes the board from what is kept now, which another page may have changed. */
  update: (change: (views: View[]) => View[]) => Promise<void>;
  /** Leaves word of what the wide tab should show. null is the whole wall. */
  request: (source: Source | null) => Promise<void>;
  /** What the panel asked to show, once. undefined when nobody asked. */
  requested: () => Promise<Source | null | undefined>;
};

/** The board in the plugin's own storage, the same for every page. */
export function createBoard(
  storage: Pick<StorageApi, 'get' | 'set' | 'delete' | 'onDidChange'>,
  on: { change: () => void; request?: () => void },
): Board {
  let views: View[] | undefined;
  const load = async () => {
    views = readBoard(await storage.get(KEY));
    on.change();
  };
  storage.onDidChange(({ key }) => {
    if (key === KEY) void load();
    if (key === OPEN) on.request?.();
  });
  void load();

  return {
    views: () => views,
    async update(change) {
      views = change(readBoard(await storage.get(KEY)));
      on.change();
      await storage.set(KEY, views as unknown as JsonValue);
    },
    async request(source) {
      await storage.set(OPEN, { source, at: Date.now() } as unknown as JsonValue);
    },
    async requested() {
      const asked = (await storage.get(OPEN)) as { source: Source | null; at: number } | null;
      if (!asked || Date.now() - asked.at > FRESH_MS) return undefined;
      await storage.delete(OPEN);
      const [view] = readBoard([{ source: asked.source }]);
      return view?.source ?? null;
    },
  };
}
