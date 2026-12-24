/** The UI block kit (RAD-177): the data each block takes, as the server's schemas in
 * radicle/platform/services/view_blocks.py define it. Docs and the MCP views in the chat
 * render the same blocks from the same data. */

export type ChartData = (string | number)[][];
export type Tone = 'neutral' | 'good' | 'bad';
export type MilestoneStatus = 'done' | 'in_progress' | 'planned';
export type StepStatus = 'done' | 'current' | 'next' | 'blocked';

type Titled = { title?: string | null };
export type Series = { name: string; values: number[] };
type Chart = Titled & { x: string[]; series: Series[]; goal?: number | null };

export type TilesBlock = Titled & {
  type: 'tiles';
  items: { label: string; value: number | string; delta?: string; hint?: string; tone?: Tone }[];
};
export type BarsBlock = Chart & { type: 'bars'; stacked?: boolean };
export type LineBlock = Chart & { type: 'line' };
export type BarlistBlock = Titled & {
  type: 'barlist';
  /** `most` draws a thin line up to the most it could reach. */
  items: { label: string; value: number; most?: number | null; note?: string | null }[];
  unit?: string;
};
export type TableBlock = Titled & {
  type: 'table';
  columns: { key: string; label: string; align?: 'left' | 'right' }[];
  rows: Record<string, number | string | null>[];
  sort?: string;
};
export type TicketRow = {
  key: string;
  title: string;
  status?: string;
  assignee?: string;
  due?: string;
  note?: string;
};
export type ListBlock = Titled & { type: 'list'; tickets: TicketRow[]; empty?: string };
export type TimelineItem = {
  date?: string;
  title: string;
  text?: string;
  status?: MilestoneStatus;
};
export type TimelineBlock = Titled & { type: 'timeline'; items: TimelineItem[] };
export type StepperBlock = Titled & {
  type: 'stepper';
  steps: { label: string; status: StepStatus; detail?: string }[];
};
export type TreeNode = { label: string; key?: string; status?: string; children?: TreeNode[] };
export type TreeBlock = Titled & { type: 'tree'; root: TreeNode };
export type DiffBlock = Titled & {
  type: 'diff';
  before: { label: string; text: string };
  after: { label: string; text: string };
};
export type PipelineBlock = Titled & {
  type: 'pipeline';
  input: string;
  steps: { label: string; detail?: string }[];
  output: string;
};
export type WaveTicket = {
  key: string;
  title: string;
  state?: 'todo' | 'in_progress' | 'done';
  size?: number | null;
  size_label?: string | null;
  warning?: string | null;
};
export type Wave = {
  label: string;
  detail?: string | null;
  current?: boolean;
  tickets: WaveTicket[];
};
export type WavesBlock = Titled & { type: 'waves'; waves: Wave[] };
export type BranchState = 'merged' | 'ready' | 'working';
/** How far a branch is, in order (RAD-171). */
export type BranchStage = 'plan' | 'dev' | 'review' | 'tests' | 'ready';
/** One deliverable of a ticket: its branch, or its pull request. */
export type BranchPart = {
  branch: string;
  base: string;
  title: string;
  state: BranchState;
  stage?: BranchStage | null;
  /** Someone is on it now. */
  active?: boolean;
  pull?: number | null;
  ahead?: number | null;
  behind?: number | null;
  checks?: 'passing' | 'running' | 'failing' | null;
  url?: string | null;
};
export type BranchRow = {
  key?: string | null;
  title: string;
  state: BranchState;
  stage?: BranchStage | null;
  added?: number;
  removed?: number;
  parts: BranchPart[];
};
/** What the rows go into: the main branch, or one that gathers work, like a wave's. */
export type BranchBase = {
  branch: string;
  detail?: string | null;
  merged?: boolean;
  done?: number | null;
  total?: number | null;
  rows: BranchRow[];
  /** Tickets of the wave without a branch yet. */
  waiting?: string[];
};
export type BranchesBlock = Titled & { type: 'branches'; trunk: string; bases: BranchBase[] };
export type VisualKind = 'diagram' | 'image' | 'chart' | 'interactive';
/** A diagram, image, chart or SVG of Docs, as search_visuals finds it (RAD-204). */
export type VisualCard = {
  id: string;
  title: string;
  description?: string | null;
  kind: VisualKind;
  tags?: string[];
  page?: string | null;
  url?: string | null;
  similarity?: number | null;
};
export type VisualsBlock = Titled & { type: 'visuals'; items: VisualCard[] };
export type NoteBlock = { type: 'note'; tone?: 'info' | 'ok' | 'warn'; text: string };
export type ConfirmBlock = {
  type: 'confirm';
  ask: string;
  action: string;
  arguments?: Record<string, unknown>;
  yes?: string;
  no?: string;
};

export type LeafBlock =
  | TilesBlock
  | BarsBlock
  | LineBlock
  | BarlistBlock
  | TableBlock
  | ListBlock
  | TimelineBlock
  | StepperBlock
  | TreeBlock
  | DiffBlock
  | PipelineBlock
  | WavesBlock
  | BranchesBlock
  | VisualsBlock
  | NoteBlock
  | ConfirmBlock;
export type TabsBlock = { type: 'tabs'; tabs: { label: string; blocks: LeafBlock[] }[] };
export type Block = LeafBlock | TabsBlock;
export type BlockType = Block['type'];

/** A JSON Schema as the server sends it; only the parts the catalog reads are typed. */
export type JsonSchema = {
  type?: string;
  const?: unknown;
  enum?: unknown[];
  $ref?: string;
  items?: JsonSchema;
  anyOf?: JsonSchema[];
  properties?: Record<string, JsonSchema>;
  required?: string[];
  $defs?: Record<string, JsonSchema>;
};
export type BlockGroup = 'numbers' | 'charts' | 'lists' | 'flows' | 'actions';
/** One block of the kit as list_view_blocks returns it. */
export type KitEntry = {
  id: BlockType;
  group: BlockGroup;
  description: string;
  schema: JsonSchema;
  example: Block;
  /** With a project (RAD-202): `example` has its data, or is the kit's when it has none yet. */
  live?: boolean;
  /** The MCP tool that draws it in the chat and what to ask for it. */
  tool?: string;
  prompt?: string;
};
