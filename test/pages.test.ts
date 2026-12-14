import assert from "node:assert/strict";
import { test } from "node:test";
import { buildPages } from "../src/pages.ts";

const trains = (n: number) => Array.from({ length: n }, (_, i) => ({ destination: `T${i + 1}`, minutes: i }));

test("pairs of trains, numbered from 1", () => {
  assert.deepEqual(buildPages([], false), [[]]);
  assert.deepEqual(buildPages(trains(1), false), [[[1, trains(1)[0]], null]]);
  const pages = buildPages(trains(3), false);
  assert.deepEqual(
    pages.map((p) => p.map((e) => e?.[0])),
    [
      [1, 2],
      [2, 3],
    ],
  );
});

test("hold first keeps the next train on top", () => {
  const pages = buildPages(trains(4), true);
  assert.deepEqual(
    pages.map((p) => p.map((e) => e?.[0])),
    [
      [1, 2],
      [1, 3],
      [1, 4],
    ],
  );
});

test("at most 9 trains", () => {
  assert.equal(buildPages(trains(20), false).length, 8);
});
