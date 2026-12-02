/* Chart colours. The categorical order is fixed and was checked with the dataviz validator on the
   white sheet (adjacent pairs: CVD ΔE ≥ 11.8, normal ΔE ≥ 20.5). Four light hues sit under 3:1 on
   white, so every chart that uses them also offers the table view. Assign slots in order, never cycle:
   a ninth series folds into the muted grey. */

export const SERIES = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"] as const;

/** series without a colour of their own: the market's other sellers */
export const MUTED = "#b7c0cf";
/** the one series the story is about (the market index) */
export const EMPHASIS = "#16213b";

export const GRID = "#e9edf3";
export const AXIS = "#c3cad6";
export const INK = "#16213b";
export const INK_SOFT = "#46526b";
export const INK_FAINT = "#69738a";

/** severity bands behind a chart: carmine, amber, blue, the review desk's own tones */
export const BAND: Record<"high" | "medium" | "low", string> = {
  high: "#b8302b",
  medium: "#e39a21",
  low: "#4f7cc4",
};

export const seriesColor = (slot: number) => (slot >= 0 && slot < SERIES.length ? SERIES[slot] : MUTED);
