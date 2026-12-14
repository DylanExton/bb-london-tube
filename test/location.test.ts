import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DEFAULT_LOCATION,
  DEFAULT_PREFS,
  MAX_FAVOURITES,
  addFavourite,
  normaliseColor,
  parseFavourites,
  parseLocation,
  prefsFromValues,
} from "../src/location.ts";

test("the default location is valid", () => {
  assert.deepEqual(parseLocation(DEFAULT_LOCATION), DEFAULT_LOCATION);
});

test("parseLocation rejects anything that no longer matches the station data", () => {
  assert.equal(parseLocation(null), null);
  assert.equal(parseLocation("district"), null);
  assert.equal(parseLocation({ ...DEFAULT_LOCATION, line: "overground" }), null);
  assert.equal(parseLocation({ ...DEFAULT_LOCATION, station: "Earl's Court" }), null);
  assert.equal(parseLocation({ ...DEFAULT_LOCATION, line: "victoria" }), null);
  assert.equal(parseLocation({ ...DEFAULT_LOCATION, direction: "sideways" }), null);
  // Stored by the old app: a station name and no NaPTAN id.
  assert.equal(parseLocation({ line: "district", station: "Earl's Court", direction: "westbound" }), null);
});

test("favourites: dedupe, cap and drop invalid entries", () => {
  const battersea = { line: "northern", station: "940GZZBPSUST", direction: "northbound" };
  assert.equal(addFavourite([DEFAULT_LOCATION], DEFAULT_LOCATION), null);

  const added = addFavourite([DEFAULT_LOCATION], battersea);
  assert.deepEqual(added, { favs: [DEFAULT_LOCATION, battersea], replaced: false });

  const full = Array.from({ length: MAX_FAVOURITES }, (_, i) => ({ ...DEFAULT_LOCATION, direction: i % 2 ? "all" : "eastbound" }));
  const replaced = addFavourite(full, battersea);
  assert.equal(replaced?.replaced, true);
  assert.equal(replaced?.favs.length, MAX_FAVOURITES);
  assert.deepEqual(replaced?.favs.at(-1), battersea);

  assert.deepEqual(parseFavourites([battersea, { line: "nope" }, 3]), [battersea]);
  assert.deepEqual(parseFavourites("x"), []);
});

test("prefsFromValues applies defaults and clamps ranges", () => {
  assert.deepEqual(prefsFromValues(null), DEFAULT_PREFS);
  assert.deepEqual(
    prefsFromValues({ hold_first: true, scroll_interval: 99, refresh_interval: 1, text_color: "#00ff00", test_mode: "yes" }),
    { holdFirst: true, scrollInterval: 30, refreshInterval: 15, color: "#00FF00FF", testMode: false },
  );
  assert.equal(normaliseColor("orange"), DEFAULT_PREFS.color);
  assert.equal(normaliseColor("#11223344"), "#11223344");
});
