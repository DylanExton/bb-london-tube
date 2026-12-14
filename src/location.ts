import { isDirection } from "./directions.ts";
import { lineById, stationById } from "./lines.ts";

/** Where the ticker shows arrivals for. Chosen in the app and kept in localStorage. */
export interface Location {
  line: string;
  /** NaPTAN id of the station. */
  station: string;
  direction: string;
}

/** Display preferences from the firmware settings screen (src/appmeta/settings.json). */
export interface Prefs {
  holdFirst: boolean;
  scrollInterval: number;
  refreshInterval: number;
  color: string;
  testMode: boolean;
}

export const DEFAULT_LOCATION: Location = { line: "district", station: "940GZZLUECT", direction: "westbound" };

export const DEFAULT_PREFS: Prefs = {
  holdFirst: false,
  scrollInterval: 5,
  refreshInterval: 30,
  color: "#F08000FF",
  testMode: false,
};

export const MAX_FAVOURITES = 5;

/** A stored location, or null when it is malformed or names a line, station or direction that no longer exists. */
export function parseLocation(value: unknown): Location | null {
  if (!value || typeof value !== "object") return null;
  const { line, station, direction } = value as Record<string, unknown>;
  if (typeof line !== "string" || typeof station !== "string" || typeof direction !== "string") return null;
  if (!lineById(line) || !stationById(line, station) || !isDirection(direction)) return null;
  return { line, station, direction };
}

export function parseFavourites(value: unknown): Location[] {
  if (!Array.isArray(value)) return [];
  const favs: Location[] = [];
  for (const item of value) {
    const loc = parseLocation(item);
    if (loc && favs.length < MAX_FAVOURITES) favs.push(loc);
  }
  return favs;
}

export const sameLocation = (a: Location, b: Location) =>
  a.line === b.line && a.station === b.station && a.direction === b.direction;

/**
 * Adds a favourite, replacing the oldest when the list is full.
 * Returns the new list, or null when it is already saved.
 */
export function addFavourite(favs: Location[], loc: Location): { favs: Location[]; replaced: boolean } | null {
  if (favs.some((f) => sameLocation(f, loc))) return null;
  const replaced = favs.length >= MAX_FAVOURITES;
  return { favs: [...favs.slice(replaced ? 1 : 0), loc], replaced };
}

export function normaliseColor(value: unknown): string {
  if (typeof value !== "string" || !/^#[0-9A-Fa-f]{6}([0-9A-Fa-f]{2})?$/.test(value)) return DEFAULT_PREFS.color;
  return (value.length === 7 ? `${value}FF` : value).toUpperCase();
}

const bool = (v: unknown, fallback: boolean) => (typeof v === "boolean" ? v : fallback);
const int = (v: unknown, fallback: number, min: number, max: number) =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback;

/** Firmware settings values → preferences, with defaults for anything missing or out of range. */
export function prefsFromValues(values: Record<string, unknown> | null): Prefs {
  if (!values) return DEFAULT_PREFS;
  return {
    holdFirst: bool(values.hold_first, DEFAULT_PREFS.holdFirst),
    scrollInterval: int(values.scroll_interval, DEFAULT_PREFS.scrollInterval, 2, 30),
    refreshInterval: int(values.refresh_interval, DEFAULT_PREFS.refreshInterval, 15, 300),
    color: normaliseColor(values.text_color),
    testMode: bool(values.test_mode, DEFAULT_PREFS.testMode),
  };
}
