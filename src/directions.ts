/** Direction codes used in src/stations.ts, in display order; same patterns as tools/generate-stations.mjs. */
const DIRECTION_CODES: [code: string, direction: string, pattern: RegExp][] = [
  ["N", "northbound", /\bnorthbound\b/],
  ["S", "southbound", /\bsouthbound\b/],
  ["E", "eastbound", /\beastbound\b/],
  ["W", "westbound", /\bwestbound\b/],
  ["I", "inner rail", /\binner rail\b/],
  ["O", "outer rail", /\bouter rail\b/],
];

export const ALL = "all";

/** "NS" → ["northbound", "southbound"]. */
export function decodeDirections(codes: string): string[] {
  return DIRECTION_CODES.filter(([code]) => codes.includes(code)).map(([, direction]) => direction);
}

export function isDirection(value: string): boolean {
  return value === ALL || DIRECTION_CODES.some(([, direction]) => direction === value);
}

/**
 * The direction a TfL platform name points to, or null when it names none.
 * TfL writes these inconsistently: "Westbound - Platform 3", "westbound platform 26", "Northbound Fast", "Platform 2".
 */
export function directionOf(platformName: string | undefined): string | null {
  const lower = (platformName ?? "").toLowerCase();
  return DIRECTION_CODES.find(([, , pattern]) => pattern.test(lower))?.[1] ?? null;
}

/** Sorts directions into display order and removes duplicates. */
export function sortDirections(directions: Iterable<string>): string[] {
  const set = new Set(directions);
  return DIRECTION_CODES.map(([, direction]) => direction).filter((d) => set.has(d));
}

const titleCase = (s: string) => s.replace(/\b[a-z]/g, (c) => c.toUpperCase());

/** "inner rail" → "Inner Rail", "all" → "All directions". */
export function directionLabel(direction: string): string {
  return direction === ALL ? "All directions" : titleCase(direction);
}

/** Compact form for lists: "westbound" → "W", "inner rail" → "Inner". */
export function directionShort(direction: string): string {
  if (direction === ALL) return "All";
  if (direction.endsWith("bound")) return direction[0].toUpperCase();
  return titleCase(direction.split(" ")[0]);
}
