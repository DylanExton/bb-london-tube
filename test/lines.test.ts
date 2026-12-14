import assert from "node:assert/strict";
import { test } from "node:test";
import { LINES, directionOptions, lineName, nextLetterIndex, stationById, stationsOf } from "../src/lines.ts";

test("all 11 Tube lines are listed", () => {
  assert.deepEqual(
    LINES.map((l) => l.id),
    [
      "bakerloo",
      "central",
      "circle",
      "district",
      "hammersmith-city",
      "jubilee",
      "metropolitan",
      "northern",
      "piccadilly",
      "victoria",
      "waterloo-city",
    ],
  );
});

test("every line has unique, well-formed stations", () => {
  for (const line of LINES) {
    const stations = stationsOf(line.id);
    assert.ok(stations.length >= 2, `${line.id} has stations`);
    const ids = new Set(stations.map((s) => s.id));
    assert.equal(ids.size, stations.length, `${line.id} has no duplicate stations`);
    for (const s of stations) {
      assert.match(s.id, /^940GZZ[A-Z0-9]+$/, `${line.id}: ${s.id}`);
      assert.ok(s.name.length > 0 && !/Underground|[^\x20-\x7E]/.test(s.name), `${line.id}: ${s.name}`);
    }
  }
});

test("stations outside the 940GZZLU prefix are included", () => {
  const northern = stationsOf("northern").map((s) => s.name);
  assert.ok(northern.includes("Battersea Power Station"));
  assert.ok(northern.includes("Nine Elms"));
});

test("stationById matches by id only and per line", () => {
  assert.equal(stationById("district", "940GZZLUECT")?.name, "Earl's Court");
  assert.equal(stationById("victoria", "940GZZLUECT"), null);
  assert.equal(stationById("district", "Earl's Court"), null);
  assert.equal(lineName("hammersmith-city"), "Hammersmith & City");
});

test("directionOptions starts with all and never drops a line direction", () => {
  const earls = stationById("district", "940GZZLUECT");
  assert.ok(earls);
  const options = directionOptions("district", earls);
  assert.equal(options[0], "all");
  assert.ok(options.includes("eastbound") && options.includes("westbound"));
  assert.equal(new Set(options).size, options.length);

  const live = directionOptions("district", { ...earls, directions: [] }, ["westbound"]);
  assert.equal(live[1], "westbound", "directions seen live come first");
});

test("nextLetterIndex jumps to the next first letter and wraps", () => {
  const stations = ["Acton", "Angel", "Bank", "Barking", "Chesham"].map((name) => ({ name }));
  assert.equal(nextLetterIndex(stations, 0), 2);
  assert.equal(nextLetterIndex(stations, 2), 4);
  assert.equal(nextLetterIndex(stations, 4), 0);
  assert.equal(nextLetterIndex([{ name: "Bank" }], 0), 0);
});
