import { ALL, decodeDirections, sortDirections } from "./directions.ts";
import { LINES, NAPTAN_PREFIX, type LineData } from "./stations.ts";

export interface Station {
  /** Full NaPTAN id, e.g. "940GZZLUECT". */
  id: string;
  name: string;
  /** Directions seen on the station's platforms; empty when unknown. */
  directions: string[];
}

export { LINES };

export function lineById(id: string): LineData | undefined {
  return LINES.find((l) => l.id === id);
}

export function lineName(id: string): string {
  return lineById(id)?.name ?? id;
}

/** Parsed on demand so only the line being browsed is held as objects. */
export function stationsOf(lineId: string): Station[] {
  const line = lineById(lineId);
  if (!line) return [];
  return line.stations.split("|").map((entry) => {
    const [code, name, dirs] = entry.split(":");
    return { id: NAPTAN_PREFIX + code, name, directions: decodeDirections(dirs ?? "") };
  });
}

export function stationById(lineId: string, id: string): Station | null {
  return stationsOf(lineId).find((s) => s.id === id) ?? null;
}

/**
 * Directions offered for a station: "all", then those seen at the station (in the shipped data or live), then the rest
 * of the line's. The shipped data is a snapshot, so a direction missing from it may still run.
 */
export function directionOptions(lineId: string, station: Station, live: string[] = []): string[] {
  const likely = sortDirections([...station.directions, ...live]);
  const rest = decodeDirections(lineById(lineId)?.directions ?? "").filter((d) => !likely.includes(d));
  return [ALL, ...likely, ...rest];
}

/** Index of the first station after `index` whose name starts with a different letter, wrapping round. */
export function nextLetterIndex(stations: { name: string }[], index: number): number {
  const count = stations.length;
  if (count === 0) return 0;
  const letter = (i: number) => stations[i].name[0]?.toUpperCase() ?? "";
  const current = letter(index);
  for (let step = 1; step < count; step++) {
    const i = (index + step) % count;
    if (letter(i) !== current) return i;
  }
  return index;
}
