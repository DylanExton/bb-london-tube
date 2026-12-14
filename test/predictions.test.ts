import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { formatDestination, liveDirections, parsePredictions, toArrivals, type Prediction } from "../src/predictions.ts";

const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), "utf8");

test("parsePredictions keeps only the fields the app uses", () => {
  const [p] = parsePredictions(fixture("earls-court-district"));
  assert.deepEqual(Object.keys(p).sort(), [
    "destinationName",
    "destinationNaptanId",
    "lineId",
    "naptanId",
    "platformName",
    "timeToStation",
    "towards",
  ]);
  assert.throws(() => parsePredictions('{"message":"nope"}'), /Unexpected TfL response/);
});

test("Earl's Court westbound lists through trains soonest first", () => {
  const arrivals = toArrivals(parsePredictions(fixture("earls-court-district")), "district", "westbound");
  assert.deepEqual(arrivals, [
    { destination: "Wimbledon", minutes: 3 },
    { destination: "Wimbledon", minutes: 12 },
    { destination: "Check front of train", minutes: 23 },
  ]);
  assert.deepEqual(toArrivals(parsePredictions(fixture("earls-court-district")), "district", "eastbound"), []);
});

test("at a terminus, turning trains are shown by direction and de-duplicated", () => {
  const arrivals = toArrivals(parsePredictions(fixture("battersea-northern")), "northern", "all");
  assert.ok(arrivals.length >= 4);
  assert.ok(arrivals.every((a) => a.destination === "Northbound"));
  const minutes = arrivals.map((a) => a.minutes);
  assert.equal(new Set(minutes).size, minutes.length, "one entry per train");
  assert.deepEqual(minutes, [...minutes].sort((a, b) => a - b));
});

test("Edgware Road (Circle): every train turns there and is still listed", () => {
  const arrivals = toArrivals(parsePredictions(fixture("edgware-road-circle")), "circle", "eastbound");
  assert.ok(arrivals.length > 0);
  assert.equal(arrivals[0].destination, "Eastbound");
});

test("terminating trains are dropped when through trains exist", () => {
  const predictions: Prediction[] = [
    { lineId: "district", naptanId: "X", destinationNaptanId: "X", destinationName: "Here", platformName: "Westbound", timeToStation: 60 },
    { lineId: "district", naptanId: "X", destinationNaptanId: "Y", destinationName: "Richmond Underground Station", platformName: "Westbound", timeToStation: 120 },
    { lineId: "piccadilly", naptanId: "X", destinationNaptanId: "Z", destinationName: "Cockfosters", platformName: "Westbound", timeToStation: 30 },
  ];
  assert.deepEqual(toArrivals(predictions, "district", "westbound"), [{ destination: "Richmond", minutes: 2 }]);
});

test("liveDirections lists the line's directions at the station", () => {
  assert.deepEqual(liveDirections(parsePredictions(fixture("earls-court-district")), "district"), ["westbound"]);
  assert.deepEqual(liveDirections(parsePredictions(fixture("earls-court-district")), "piccadilly"), []);
});

test("formatDestination", () => {
  assert.equal(formatDestination("Upminster Underground Station"), "Upminster");
  assert.equal(formatDestination("Heathrow Terminal 5 Station"), "Heathrow Terminal 5");
  assert.equal(formatDestination("Check Front of Train"), "Check front of train");
  assert.equal(formatDestination("King\u2019s Cross"), "King's Cross");
});
