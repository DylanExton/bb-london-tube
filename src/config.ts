import { loadValues } from "@shared/settings";
import { APP, report } from "./app";
import { DEFAULT_LOCATION, parseFavourites, parseLocation, prefsFromValues, type Location, type Prefs } from "./location.ts";

const LOCATION_KEY = "location";
const FAVOURITES_KEY = "favourites";

function readJson(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch (err) {
    report(err);
    return null;
  }
}

/** Every setItem rewrites the whole store to flash: call only when the user confirms a change. */
function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    report(err);
  }
}

export async function loadPrefs(): Promise<Prefs> {
  return prefsFromValues(await loadValues(APP));
}

export function loadLocation(): Location {
  return parseLocation(readJson(LOCATION_KEY)) ?? DEFAULT_LOCATION;
}

export function saveLocation(loc: Location): void {
  writeJson(LOCATION_KEY, loc);
}

export function loadFavourites(): Location[] {
  return parseFavourites(readJson(FAVOURITES_KEY));
}

export function saveFavourites(favs: Location[]): void {
  writeJson(FAVOURITES_KEY, favs);
}
