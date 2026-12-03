export type Severity = "low" | "medium" | "high";
export type Decision = "pending" | "confirmed" | "rejected";
export type RunStatus = "none" | "running" | "done" | "partial";

export interface Notice {
  ok: boolean | null;
  days: number | null;
}

export interface Version {
  id: number;
  doc_id: number;
  fetched_at: string;
  effective_date: string | null;
  content_hash: string;
  length: number;
  run_status: RunStatus;
  run_info: { cost_usd?: number; error?: string; prompt_version?: string; finished_at?: string };
  progress: { clauses: number; analyzed: number };
  findings: { unfair: number; high: number; confirmed: number; rejected: number };
  notice: Notice;
  document?: { id: number; company: string; title: string; profile: string; url: string | null; collection?: { id: number; name: string } | null };
}

export interface DocumentRow {
  id: number;
  company: string;
  title: string;
  profile: string;
  profile_title: string;
  url: string | null;
  synthetic: boolean;
  collection: { id: number; name: string } | null;
  created_at: string;
  n_versions: number;
  latest_version: Version | null;
}

export interface Law {
  id: string;
  label: string;
  law?: string;
  law_title?: string;
  article?: string;
  title: string;
  source: string;
  act?: string;
  excerpt: string;
  text?: string;
}

export interface Clause {
  id: string;
  number: string | null;
  text: string;
  position?: number;
  analyzed?: boolean;
}

export interface Finding {
  id: number;
  version_id: number;
  clause_id: string;
  clause: Clause & { position: number };
  unfair: boolean;
  category: string | null;
  category_label: string;
  law_refs: string[];
  laws: Law[];
  severity: Severity | null;
  rationale: string;
  quote: string;
  model: string;
  decision: Decision;
  note: string;
  reviewed_at: string | null;
}

export interface Profile {
  name: string;
  title: string;
  categories: { code: string; label: string }[];
  laws: string[];
}

export interface DiffItem {
  op: "added" | "removed" | "changed";
  old: string;
  new: string;
}

export interface DiffResult {
  from: Version;
  to: Version;
  items: DiffItem[];
  summary: Partial<Record<DiffItem["op"], number>>;
}

export interface Meta {
  llm: string;
  categories: { code: string; label: string }[];
  laws: { code: string; label: string }[];
  n_articles: number;
}

export interface BenchRow {
  precision: number;
  recall: number;
  f1: number;
  category_accuracy: number;
  law_ref_hit: number;
  n: number;
  by_source?: Record<string, BenchRow>;
}

export interface Stats {
  totals: { documents: number; versions: number; clauses: number; unfair: number; notice_violations?: number };
  by_category: Record<string, number>;
  by_company: Record<string, number>;
  by_severity: Partial<Record<Severity, number>>;
  by_decision: Partial<Record<Decision, number>>;
  category_labels: Record<string, string>;
  benchmark: null | {
    date?: string;
    n?: number;
    models?: Record<string, string>;
    prompt_version?: string;
    cost_usd?: number;
    llm?: BenchRow;
    baseline?: BenchRow;
  };
}

export type SourceKind = "builtin" | "lexuz" | "url" | "file" | "text";

export interface LegalSource {
  id: number;
  code: string;
  title: string;
  act: string;
  kind: SourceKind;
  url: string | null;
  n_articles: number;
  n_collections: number;
  created_at: string;
  articles?: { id: string; article: string; title: string; excerpt: string }[];
  collections?: { id: number; name: string }[];
}

export interface Collection {
  id: number;
  name: string;
  description: string;
  color: string;
  created_at: string;
  updated_at: string;
  n_sources: number;
  n_articles: number;
  n_documents: number;
  sources: LegalSource[];
  documents?: DocumentRow[];
}

export interface CompanyGraph {
  company: string;
  documents: {
    id: number;
    title: string;
    profile: string;
    profile_title: string;
    collection: { id: number; name: string } | null;
    version_id: number | null;
    fetched_at: string | null;
    findings: Finding[];
  }[];
}

/* ------------------------------------------------------------------ market radar (mirrors backend/radar/views.py) */

export type SignalKind = "parallel_price" | "price_rigidity" | "supply_withholding" | "dominant_spike" | "pass_through" | "variance_screen";

export interface RadarLive {
  last_ok_at: string | null;
  last_error: string;
  last_error_at: string | null;
  lots_today: number;
  demo: boolean;
}

/** the boundary of a market with synthetic history: the last synthetic day and the first real one */
export interface RadarHistory {
  synthetic_until: string;
  real_from: string;
}

export interface RadarMarketRow {
  code: string;
  title: string;
  group: string;
  unit: string;
  auto: boolean;
  synthetic_share: number;
  /** synthetic history before the first real day (null for an ordinary market) */
  history?: RadarHistory | null;
  last_price: number | null;
  change_7d: number | null;
  change_30d: number | null;
  spark: (number | null)[];
  risk: number;
  signals_open: number;
  retail: boolean;
  regulated: boolean;
  regulated_note: string;
}

export interface RadarOverview {
  live: RadarLive;
  totals: { markets: number; sellers: number; lots_today: number; signals_open: number; reviewed: number };
  markets: RadarMarketRow[];
  /** group code -> Uzbek title */
  groups: Record<string, string>;
  /** trading days collected, and how many the first and all screens need */
  history: { days: number; first_screen_days: number; all_screens_days: number };
}

export interface RadarSignal {
  id: number;
  market: string;
  kind: SignalKind | string;
  kind_label: string;
  start: string;
  end: string;
  score: number;
  severity: Severity;
  sellers: { id: number; name: string; synthetic: boolean }[];
  evidence: Record<string, unknown> & { window?: [string, string]; region?: string; groups?: Record<string, string[]> };
  law_refs: string[];
  laws: Law[];
  explanation: string;
  decision: Decision;
  note: string;
  reviewed_at: string | null;
  synthetic: boolean;
  /** estimated harm in so'm, null on a signal stored before harm was computed */
  harm?: Harm | null;
}

export interface RadarSellerRow {
  id: number;
  name: string;
  synthetic: boolean;
  simulated: boolean;
  share: number;
  change_30d: number | null;
  group: string | null;
}

export interface RadarMarketDetail {
  market: RadarMarketRow;
  days: string[];
  /** the window asked for, in trading days; `days` may be shorter when the database holds less */
  period_days: number;
  sellers: RadarSellerRow[];
  price: Record<string, (number | null)[]>;
  offered: Record<string, number[]>;
  sold: number[];
  deal_price: (number | null)[];
  index: (number | null)[];
  retail: Record<string, (number | null)[]>;
  usd: number[];
  factor_ok: boolean;
  signals: RadarSignal[];
  /** the market's harm over the union of its signal windows; null without a price signal */
  harm?: Harm | null;
  history?: RadarHistory | null;
}

export type AffiliationKind = "director" | "founder" | "address";

export interface RadarAffiliation {
  a: number;
  b: number;
  kind: AffiliationKind;
  detail: string;
}

export interface RadarSellerDetail {
  seller: { id: number; name: string; tin: string | null; region: string; synthetic: boolean; simulated: boolean };
  markets: { code: string; title: string; signals: RadarSignal[] }[];
  affiliates: { id: number; name: string; kind: AffiliationKind; detail: string }[];
}

export interface RadarStats {
  by_kind: Record<string, number>;
  by_market: Record<string, number>;
  by_severity: Partial<Record<Severity, number>>;
  by_decision: Partial<Record<Decision, number>>;
  benchmark: null | {
    date: string;
    seeds: [number, number];
    world?: { days: number; markets: number };
    precision_mean: number;
    recall_mean: number;
    precision_min: number;
    recall_min: number;
    fp_innocent_total: number;
    median_delay_days: number | null;
    by_kind: Record<string, { planted: number; found: number }>;
  };
}

// --- investigation workbench (Tergov stoli) ---

export type EntityKind = "market" | "seller" | "signal" | "law" | "cartel";
/** a card the inspector makes: kept on the board only, no server entity behind it */
export type CustomType = "person" | "address" | "document" | "fact";
export type BoardKind = EntityKind | "custom";
export type CaseStatus = "open" | "review" | "closed";

export interface BoardNode {
  id: string; // `${kind}:${ref}`
  kind: BoardKind;
  ref: string;
  x: number;
  y: number;
  pinned: boolean;
  /** own cards (kind "custom") only */
  title?: string;
  text?: string;
  ctype?: CustomType;
}

export interface BoardString {
  id: string;
  a: string;
  b: string;
  label: string;
  /** an arrow from a to b ("a ergaşadi b"); absent for a plain string */
  directed?: boolean;
}

export interface BoardNote {
  id: string;
  text: string;
  x: number;
  y: number;
}

export interface Board {
  nodes: BoardNode[];
  strings: BoardString[];
  notes: BoardNote[];
}

export interface CaseSummary {
  id: number;
  title: string;
  status: CaseStatus;
  version: number;
  synthetic: boolean;
  created_at: string;
  updated_at: string;
  size: number;
}

export interface Case extends CaseSummary {
  board: Board;
}

export interface CasePatch {
  version: number;
  title?: string;
  status?: CaseStatus;
  board?: Board;
}

export interface EntityFact {
  label: string;
  value: string;
  tone: "plain" | "red" | "green";
  source: string | null;
}

export interface EntityFlag {
  label: string;
  law_ref: string;
}

export interface EntityExpand {
  rel: string;
  label: string;
  count: number;
}

export interface Entity {
  kind: EntityKind;
  ref: string;
  title: string;
  subtitle: string;
  synthetic: boolean;
  facts: EntityFact[];
  flags: EntityFlag[];
  expand: EntityExpand[];
  link: string | null;
}

export interface EntityRef {
  kind: EntityKind;
  ref: string;
  title: string;
  subtitle: string;
}

export interface BoardEdge {
  a: string;
  b: string;
  label: string;
  directed?: boolean;
}

export interface Expansion {
  items: EntityRef[];
  edges: BoardEdge[];
  total: number;
}

export interface SearchResult {
  markets: EntityRef[];
  sellers: EntityRef[];
  laws: EntityRef[];
}

export interface CartelMember {
  id: number;
  name: string;
  share: number;
  price: number | null;
}

export interface Cartel {
  ref: string;
  market: { code: string; title: string; unit: string };
  members: CartelMember[];
  share: number;
  price: number | null;
  spread: number;
  day: string | null;
  days: number;
  moved_together: number;
  window_days: number;
  regulated: boolean;
  regulated_note: string;
  all_sellers: boolean;
  lots: { lot_id: string; day: string; seller: string; unit_price: number }[];
  law_ref: string;
}

export interface DataRange {
  first: string | null;
  last: string | null;
  count: number;
  days: number;
}

export interface RadarBackfill {
  state: "idle" | "running" | "done" | "error";
  pages_total: number;
  pages_done: number;
  deals_added: number;
  started_at: string | null;
  finished_at: string | null;
  error: string;
  max_pages: number;
  data: { lots: DataRange; deals: DataRange };
}

/* Replay ("Kuzatuv"): one frame per trading day. */
export type ReplayKind = "cluster" | "moved_together" | "withhold_rise" | "leader_jump";

export interface ReplayFrameSeller {
  id: number;
  price: number;
  offered: number;
  sold: number;
}

export interface ReplayFrame {
  day: string;
  index: number | null;
  volume: number | null;
  deal_price: number | null;
  sellers: ReplayFrameSeller[];
}

export interface ReplayEvent {
  id: string;
  kind: ReplayKind;
  day: string;
  sellers: number[];
  strength: number;
  text: string;
  accuracy: number | null;
  accuracy_n: number;
  alert: boolean;
  /** the articles the facts point to, each with its reason; empty with a note when none fits */
  laws: { ref: string; why: string }[];
  law_note: string;
}

export interface ReplaySeller {
  id: number;
  name: string;
  synthetic: boolean;
  simulated: boolean;
}

export interface ReplayMarket {
  market: { code: string; title: string; unit: string; regulated: boolean };
  period_days: number;
  days: string[];
  synthetic: boolean;
  history?: RadarHistory | null;
  sellers: ReplaySeller[];
  frames: ReplayFrame[];
  events: ReplayEvent[];
  signals: { id: number; kind: string; kind_label: string; start: string; end: string; score: number }[];
  harm?: HarmTrack | null;
}

export interface ReplayWallMarket {
  code: string;
  title: string;
  risk: number;
  synthetic: boolean;
  history?: RadarHistory | null;
  change: (number | null)[];
  heat: number[];
  /** running estimated harm in so'm per day */
  harm?: number[];
}

export interface ReplayWallEvent extends ReplayEvent {
  market: { code: string; title: string };
}

export interface ReplayWall {
  period_days: number;
  days: string[];
  markets: ReplayWallMarket[];
  events: ReplayWallEvent[];
  /** only on the synthetic demo archive: the recorded period */
  demo?: { synthetic: true; period: [string, string] };
  harm?: HarmWall;
}

/** One sitting in front of the replay, saved as it goes (see /api/radar/sessions). */
export interface WatchSession {
  id: number;
  scope: "wall" | "market";
  market_code: string;
  title: string;
  demo: boolean;
  period_days: number;
  total_days: number;
  /** the tape's first and last trading day */
  first_day: string | null;
  last_day: string | null;
  day: string | null;
  day_index: number;
  furthest_index: number;
  speed: number;
  alert_days: string[];
  stopped_days: string[];
  note: string;
  created_at: string;
  updated_at: string;
}

export type WatchSessionPatch = Partial<
  Pick<WatchSession, "title" | "period_days" | "total_days" | "first_day" | "last_day" | "day" | "day_index" | "speed" | "alert_days" | "stopped_days" | "note">
>;

/* Estimated harm ("Taxminiy zarar"), see ziyrak/market/harm.py. All sums are in so'm and always an estimate. */
export interface Harm {
  status: "ok" | "none";
  method: string;
  method_label: string;
  low: number;
  central: number;
  high: number;
  overcharge_pct: number;
  overcharge_unit: number;
  volume: number;
  unit: string;
  scope: "market" | "sellers";
  share: number;
  days: number;
  baseline_days: number;
  reason: string;
  assumptions: string[];
  /** which part of a mixed market the estimate comes from */
  part?: "synthetic" | "real";
  synthetic?: boolean;
}

/** The running harm of one market's replay: cumulative per day, with the band. */
export interface HarmTrack {
  unit: string;
  method: string;
  method_label: string;
  cumulative: number[];
  low: number[];
  high: number[];
  total: number;
  assumptions: string[];
}

/** The same summed over every market of the wall. */
export interface HarmWall {
  cumulative: number[];
  low: number[];
  high: number[];
  total: number;
  method_label: string;
  assumptions: string[];
}

/* Price leadership ("Narx yetakçiligi"): who moves first, who follows, against chance. */
export interface LeaderPair {
  leader_day: string;
  follower_day: string;
  lag: number;
  direction: "up" | "down";
  leader_change: number;
  follower_change: number;
  leader_lots: string[];
  follower_lots: string[];
}

export interface LeaderEdge {
  leader: string;
  follower: string;
  leader_id: number | null;
  follower_id: number | null;
  count: number;
  opportunities: number;
  share: number;
  median_lag: number;
  expected: number;
  lift: number;
  p: number;
  reverse: number;
  strength: number;
  pairs: LeaderPair[];
  text: string;
}

export interface LeaderSeller {
  id: number | null;
  name: string;
  events: number;
  leads: number;
  follows: number;
}

export interface MarketLeaders {
  market: { code: string; title: string; unit: string };
  days: string[];
  synthetic: boolean;
  sellers: LeaderSeller[];
  leaders: { id: number | null; seller: string; followers: string[]; strength: number }[];
  edges: LeaderEdge[];
  note: string;
}

/* Imhof statistical screens (backend/radar/imhof_view.py); a model trained on synthetic worlds only. */
export type ImhofScreen = "cv" | "spread" | "kurtosis" | "skewness" | "rel_distance";

export interface RadarImhofColumn {
  label: string;
  value: (number | null)[];
  /** median of the last 10 days */
  recent: (number | null)[];
  /** quartile band of the 30 days before them: the baseline */
  base_lo: (number | null)[];
  base_hi: (number | null)[];
}

export interface RadarImhofDriver {
  feature: string;
  label: string;
  push: number;
  value: number;
}

export interface RadarImhof {
  market: string;
  synthetic: boolean;
  days: string[];
  sellers: number[];
  screens: Record<ImhofScreen, RadarImhofColumn>;
  probability: (number | null)[];
  drivers: RadarImhofDriver[][];
  threshold: number | null;
  streak_days: number | null;
  alarms: { start: string; end: string }[];
  model: { trained_on: string; synthetic: boolean } | null;
}
