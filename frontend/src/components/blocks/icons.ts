import {
  ChartBarBig,
  ChartColumn,
  ChartLine,
  CircleHelp,
  FileDiff,
  Hash,
  ListChecks,
  ListOrdered,
  Milestone,
  Network,
  PanelTop,
  StickyNote,
  Table2,
  Waves,
  Workflow,
  type LucideIcon,
} from 'lucide-react';
import type { BlockType } from './types';

/** One icon per block of the kit, for its catalog and for the views made of them. */
export const BLOCK_ICONS: Record<BlockType, LucideIcon> = {
  tiles: Hash,
  bars: ChartColumn,
  line: ChartLine,
  barlist: ChartBarBig,
  table: Table2,
  list: ListChecks,
  timeline: Milestone,
  stepper: ListOrdered,
  tree: Network,
  diff: FileDiff,
  pipeline: Workflow,
  waves: Waves,
  note: StickyNote,
  confirm: CircleHelp,
  tabs: PanelTop,
};
