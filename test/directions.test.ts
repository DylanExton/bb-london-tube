import assert from "node:assert/strict";
import { test } from "node:test";
import { decodeDirections, directionLabel, directionOf, directionShort, isDirection, sortDirections } from "../src/directions.ts";

test("directionOf reads TfL's inconsistent platform names", () => {
  assert.equal(directionOf("Westbound - Platform 3"), "westbound");
  assert.equal(directionOf("westbound platform 26"), "westbound");
  assert.equal(directionOf("Northbound Fast"), "northbound");
  assert.equal(directionOf("Inner Rail - Platform 1"), "inner rail");
  assert.equal(directionOf("Platform 2"), null);
  assert.equal(directionOf("North / South"), null);
  assert.equal(directionOf(undefined), null);
});

test("decodeDirections and sortDirections keep display order", () => {
  assert.deepEqual(decodeDirections("WE"), ["eastbound", "westbound"]);
  assert.deepEqual(decodeDirections(""), []);
  assert.deepEqual(sortDirections(["outer rail", "northbound", "northbound"]), ["northbound", "outer rail"]);
});

test("labels", () => {
  assert.equal(directionLabel("all"), "All directions");
  assert.equal(directionLabel("inner rail"), "Inner Rail");
  assert.equal(directionShort("westbound"), "W");
  assert.equal(directionShort("outer rail"), "Outer");
  assert.ok(isDirection("all"));
  assert.ok(isDirection("southbound"));
  assert.ok(!isDirection("upwards"));
});
