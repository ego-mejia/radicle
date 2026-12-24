import type { PluginRequestInput, PluginRequestOutput, PluginRequests } from 'orca';

type Name = keyof PluginRequests;
type Ask = <K extends Name>(
  name: K,
  input: PluginRequestInput<K>,
) => Promise<PluginRequestOutput<K>>;
type Entry = { answer?: unknown; round: number };

/** Answers a page draws from. Reading one that is missing or old asks for it, and the page is
 * drawn again when it arrives; meanwhile the last answer stays on screen. */
export type Queries = {
  read: <K extends Name>(
    name: K,
    ...input: undefined extends PluginRequestInput<K> ? [] : [input: PluginRequestInput<K>]
  ) => PluginRequestOutput<K> | undefined;
  /** Asks again for whatever is drawn from now on. */
  refresh: () => void;
  /** Forgets everything, as when the connection changes. */
  clear: () => void;
};

export function createQueries(ask: Ask, onChange: () => void): Queries {
  let entries = new Map<string, Entry>();
  let round = 1;

  return {
    read(name, ...input) {
      type Output = PluginRequestOutput<typeof name>;
      const key = JSON.stringify([name, ...input]);
      const entry = entries.get(key) ?? { round: 0 };
      if (entry.round !== round) {
        const mine = round;
        entry.round = round;
        entries.set(key, entry);
        void ask(name, input[0] as PluginRequestInput<typeof name>).then((answer) => {
          // A newer question, or another connection, already took its place.
          if (entries.get(key) !== entry || entry.round !== mine) return;
          if (JSON.stringify(answer) === JSON.stringify(entry.answer)) return;
          entry.answer = answer;
          onChange();
        });
      }
      return entry.answer as Output | undefined;
    },
    refresh() {
      round += 1;
      onChange();
    },
    clear() {
      entries = new Map();
      onChange();
    },
  };
}
