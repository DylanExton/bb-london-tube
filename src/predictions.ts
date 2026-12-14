import { ALL, directionLabel, directionOf, sortDirections } from "./directions.ts";
import { ascii } from "./text.ts";

export interface Arrival {
  destination: string;
  minutes: number;
}

/** The fields of a TfL arrival prediction the app uses. */
export interface Prediction {
  lineId?: string;
  naptanId?: string;
  platformName?: string;
  destinationNaptanId?: string;
  destinationName?: string;
  towards?: string;
  timeToStation?: number;
}

export const TEST_ARRIVALS: Arrival[] = [
  { destination: "Upminster", minutes: 0 },
  { destination: "Edgware Road (Circle Line)", minutes: 0 },
  { destination: "Tower Hill", minutes: 3 },
  { destination: "Ealing Broadway", minutes: 7 },
  { destination: "Richmond", minutes: 12 },
  { destination: "Kensington (Olympia)", minutes: 18 },
  { destination: "Heathrow Terminal 5", minutes: 24 },
];

const KEPT_FIELDS = new Set([
  "lineId",
  "naptanId",
  "platformName",
  "destinationNaptanId",
  "destinationName",
  "towards",
  "timeToStation",
]);

/** Parses a TfL arrivals response, keeping only the fields used: the heap is small. */
export function parsePredictions(text: string): Prediction[] {
  const data: unknown = JSON.parse(text, (key, value) =>
    key === "" || /^\d+$/.test(key) || KEPT_FIELDS.has(key) ? value : undefined,
  );
  if (!Array.isArray(data)) throw new Error("Unexpected TfL response");
  return data as Prediction[];
}

export function formatDestination(name: string): string {
  if (name.startsWith("Check ")) return "Check front of train";
  for (const suffix of [" Underground Station", " Station"]) {
    if (name.endsWith(suffix)) return ascii(name.slice(0, -suffix.length));
  }
  return ascii(name);
}

const onLine = (p: Prediction, line: string) => (p.lineId ?? "").toLowerCase() === line;

/** Trains whose journey ends here. */
const terminates = (p: Prediction) => !!p.destinationNaptanId && p.destinationNaptanId === p.naptanId;

function destinationOf(p: Prediction): string {
  if (terminates(p)) {
    // TfL gives no onward destination for a train that turns round here; its platform still says where it goes next.
    const dir = directionOf(p.platformName);
    if (dir) return directionLabel(dir);
  }
  return formatDestination(p.destinationName || p.towards || "Unknown");
}

/**
 * Departures on the line, in the direction (or all), soonest first.
 * Trains terminating here are left out when through trains exist; at a terminus they are the departures.
 */
export function toArrivals(predictions: Prediction[], line: string, direction: string): Arrival[] {
  const matching = predictions.filter(
    (p) => onLine(p, line) && (direction === ALL || directionOf(p.platformName) === direction),
  );
  const through = matching.filter((p) => !terminates(p));
  const chosen = through.length > 0 ? through : matching;

  // At a terminus TfL often predicts the same train on two platforms at the same second.
  const seen = new Set<string>();
  const arrivals: Arrival[] = [];
  for (const p of chosen) {
    const destination = destinationOf(p);
    const key = `${destination}|${p.timeToStation ?? 0}`;
    if (seen.has(key)) continue;
    seen.add(key);
    arrivals.push({ destination, minutes: Math.max(0, Math.round((p.timeToStation ?? 0) / 60)) });
  }
  return arrivals.sort((a, b) => a.minutes - b.minutes);
}

/** Directions that appear in the line's platform names at this station right now. */
export function liveDirections(predictions: Prediction[], line: string): string[] {
  const found: string[] = [];
  for (const p of predictions) {
    if (!onLine(p, line)) continue;
    const dir = directionOf(p.platformName);
    if (dir) found.push(dir);
  }
  return sortDirections(found);
}
