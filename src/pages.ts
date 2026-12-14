import type { Arrival } from "./predictions.ts";

export type Entry = [number, Arrival];
export type Page = (Entry | null)[];

const MAX_ARRIVALS = 9;

/** Two rows per page: consecutive pairs, or the first arrival held on top with the rest cycling below it. */
export function buildPages(arrivals: Arrival[], holdFirst: boolean): Page[] {
  const n = Math.min(arrivals.length, MAX_ARRIVALS);
  if (n === 0) return [[]];
  if (n === 1) return [[[1, arrivals[0]], null]];
  const pages: Page[] = [];
  for (let i = 0; i < n - 1; i++) {
    pages.push(holdFirst ? [[1, arrivals[0]], [i + 2, arrivals[i + 1]]] : [[i + 1, arrivals[i]], [i + 2, arrivals[i + 1]]]);
  }
  return pages;
}
