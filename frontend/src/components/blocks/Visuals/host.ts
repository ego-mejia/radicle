import { createContext, type ReactNode } from 'react';
import type { VisualCard } from '../types';

/** What the place that shows the cards can do with them: the app draws each visual, and a
 * chat also tells the agent which one the person picked. */
export type VisualsHost = {
  draw?: (item: VisualCard) => ReactNode;
  /** The person's answer: a card, or null for "none of these". Without it there is no picking. */
  onPick?: (item: VisualCard | null) => void;
  /** The id of the picked card, or 'none'. */
  picked?: string;
  onOpen?: (url: string) => void;
};
export const VisualsContext = createContext<VisualsHost>({});
