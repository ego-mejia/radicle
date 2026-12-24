import {
  ChartBarBig,
  ChartColumn,
  ChartLine,
  CircleHelp,
  FileDiff,
  GalleryHorizontal,
  GitBranch,
  Hash,
  Image,
  ListChecks,
  ListOrdered,
  Milestone,
  MousePointerClick,
  Network,
  PanelTop,
  StickyNote,
  Table2,
  Waves,
  Workflow,
  type LucideIcon,
} from 'lucide-react';
import type { BlockType, VisualKind } from './types';

/** One icon per block of the kit, for its catalog and for the views made of them. */
export const BLOCK_ICONS: Record<BlockType, LucideIcon> = {
  tiles: Hash,
  bars: ChartColumn,
  line: ChartLine,
  barlist: ChartBarBig,
  table: Table2,
  list: ListChecks,
  timeline: Milestone,
  visuals: GalleryHorizontal,
  stepper: ListOrdered,
  tree: Network,
  diff: FileDiff,
  pipeline: Workflow,
  waves: Waves,
  branches: GitBranch,
  note: StickyNote,
  confirm: CircleHelp,
  tabs: PanelTop,
};

export const VISUAL_ICONS: Record<VisualKind, LucideIcon> = {
  diagram: Workflow,
  image: Image,
  chart: ChartColumn,
  interactive: MousePointerClick,
};
