import { liveDirections, parsePredictions, toArrivals, type Arrival, type Prediction } from "./predictions.ts";

const TFL_API_BASE_URL = "https://api.tfl.gov.uk";
const REQUEST_TIMEOUT_MS = 15_000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("TfL request timed out")), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

async function fetchPredictions(line: string, naptan: string): Promise<Prediction[]> {
  const url = `${TFL_API_BASE_URL}/Line/${encodeURIComponent(line)}/Arrivals/${encodeURIComponent(naptan)}`;
  const resp = await withTimeout(fetch(url), REQUEST_TIMEOUT_MS);
  if (!resp.ok) throw new Error(`TfL HTTP ${resp.status}`);
  return parsePredictions(await withTimeout(resp.text(), REQUEST_TIMEOUT_MS));
}

export async function getArrivals(line: string, naptan: string, direction: string): Promise<Arrival[]> {
  return toArrivals(await fetchPredictions(line, naptan), line, direction);
}

export async function getLiveDirections(line: string, naptan: string): Promise<string[]> {
  return liveDirections(await fetchPredictions(line, naptan), line);
}
