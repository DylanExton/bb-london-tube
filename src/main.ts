import { report } from "./app";
import { loadFavourites, loadLocation, loadPrefs, saveFavourites, saveLocation } from "./config";
import { ALL, directionLabel, directionShort } from "./directions.ts";
import { LINES, directionOptions, lineName, nextLetterIndex, stationById, stationsOf, type Station } from "./lines.ts";
import { DEFAULT_PREFS, addFavourite, sameLocation, type Location, type Prefs } from "./location.ts";
import { buildPages, type Page } from "./pages.ts";
import { TEST_ARRIVALS, type Arrival } from "./predictions.ts";
import { clearAll, show } from "./screen";
import { getArrivals, getLiveDirections } from "./tfl";
import { menuFrame, noticeFrame, statusFrame, tickerFrame, type Frame } from "./views.ts";

const FLASH_MS = 1500;
const RETRY_BASE_MS = 5000;
const RETRY_MAX_MS = 120_000;

interface MenuItem {
  label: string;
  select?: () => void;
  long?: () => void;
}

interface MenuScreen {
  title: string;
  items: MenuItem[];
  index: number;
  /** Rebuilds the items when the screen is shown again, so labels reflect the current choices. */
  rebuild?: () => MenuItem[];
  /** What `start` does on this screen, e.g. jump to the next letter. */
  start?: () => void;
}

type Timer = ReturnType<typeof setTimeout> | undefined;

let prefs: Prefs = DEFAULT_PREFS;
let here: Location = loadLocation();
let station: Station | null = null;
let ready = false;
let stopped = false;

let arrivals: Arrival[] | null = null;
let pages: Page[] = [[]];
let pageIndex = 0;
let lastError = false;
let failures = 0;
let lastFetchAt = 0;
/** Bumped when the location changes, so responses for the old one are discarded. */
let generation = 0;
let inFlight = false;

/** Open menu screens, innermost last; empty while the ticker is showing. */
let menu: MenuScreen[] = [];

let pageTimer: Timer;
let refreshTimer: Timer;
let flashTimer: Timer;
let unbind: (() => void) | undefined;

const topScreen = () => menu[menu.length - 1];

function placeLabel(loc: Location, st: Station | null): string {
  const name = st?.name ?? "Unknown station";
  return loc.direction === ALL ? name : `${name} ${directionShort(loc.direction)}`;
}

const favouriteLabel = (f: Location) => `${placeLabel(f, stationById(f.line, f.station))}, ${lineName(f.line)}`;

// ---- Drawing ----

function tickerView(): Frame {
  if (!station) return statusFrame("No station chosen", "Press OK to pick one", prefs.color);
  const title = placeLabel(here, station);
  if (!arrivals) return statusFrame(title, lastError ? "Can't reach TfL, retrying" : "Loading...", prefs.color);
  if (arrivals.length === 0) return statusFrame(title, "No trains", prefs.color);
  return tickerFrame(pages[pageIndex] ?? [], prefs.color);
}

function redraw(): void {
  if (stopped || !ready) return;
  clearTimeout(flashTimer);
  flashTimer = undefined;
  const screen = topScreen();
  if (screen) {
    const item = screen.items[screen.index];
    show(menuFrame(screen.title, item?.label ?? "", screen.index, screen.items.length, prefs.color));
  } else {
    show(tickerView());
  }
}

/** Shows a short message, then returns to whatever is current. */
function flash(text: string): void {
  show(noticeFrame(text, prefs.color));
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => {
    flashTimer = undefined;
    redraw();
  }, FLASH_MS);
}

// ---- Ticker ----

function rebuildPages(): void {
  pages = buildPages(arrivals ?? [], prefs.holdFirst);
  pageIndex = Math.min(pageIndex, pages.length - 1);
}

function startTicker(): void {
  redraw();
  restartPageTimer();
  const age = Date.now() - lastFetchAt;
  const interval = prefs.refreshInterval * 1000;
  if (arrivals && age < interval) scheduleRefresh(interval - age);
  else void refreshNow();
}

function stopTicker(): void {
  clearTimeout(pageTimer);
  clearTimeout(refreshTimer);
  pageTimer = undefined;
  refreshTimer = undefined;
}

/** (Re)starts the page countdown, so a manual step holds the page for one full interval. */
function restartPageTimer(): void {
  clearTimeout(pageTimer);
  pageTimer = undefined;
  if (stopped || menu.length > 0 || pages.length < 2) return;
  pageTimer = setTimeout(() => {
    pageTimer = undefined;
    pageIndex = (pageIndex + 1) % pages.length;
    if (!flashTimer) redraw();
    restartPageTimer();
  }, prefs.scrollInterval * 1000);
}

function stepPage(delta: number): void {
  if (pages.length < 2) return;
  pageIndex = (pageIndex + delta + pages.length) % pages.length;
  redraw();
  restartPageTimer();
}

function scheduleRefresh(delay: number): void {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => {
    refreshTimer = undefined;
    void refreshNow();
  }, delay);
}

async function refreshNow(): Promise<void> {
  clearTimeout(refreshTimer);
  refreshTimer = undefined;
  if (stopped || menu.length > 0 || inFlight || !station) return;

  const gen = generation;
  inFlight = true;
  try {
    const result = prefs.testMode ? TEST_ARRIVALS : await getArrivals(here.line, station.id, here.direction);
    if (gen === generation) {
      arrivals = result;
      failures = 0;
      lastError = false;
      lastFetchAt = Date.now();
      rebuildPages();
    }
  } catch (err) {
    if (gen === generation) {
      failures += 1;
      lastError = true;
      report(err);
    }
  } finally {
    inFlight = false;
  }

  if (stopped || menu.length > 0) return;
  if (gen !== generation) {
    void refreshNow();
    return;
  }
  const interval = prefs.refreshInterval * 1000;
  // Failures back off from 5 s, doubling up to 2 min, instead of hammering TfL while offline.
  const delay = failures > 0 ? Math.min(Math.max(interval, RETRY_MAX_MS), RETRY_BASE_MS * 2 ** (failures - 1)) : interval;
  scheduleRefresh(delay);
  if (!flashTimer) redraw();
  if (!pageTimer) restartPageTimer();
}

// ---- Location and favourites ----

function setLocation(loc: Location): void {
  if (sameLocation(loc, here) && station) return;
  here = loc;
  station = stationById(loc.line, loc.station);
  saveLocation(loc);
  generation += 1;
  arrivals = null;
  lastError = false;
  failures = 0;
  lastFetchAt = 0;
  pages = [[]];
  pageIndex = 0;
}

function saveFavourite(): void {
  if (!station) {
    flash("Pick a station first");
    return;
  }
  const result = addFavourite(loadFavourites(), here);
  if (!result) {
    flash("Already saved");
    return;
  }
  saveFavourites(result.favs);
  flash(result.replaced ? "Saved, oldest removed" : "Saved");
}

/** Start on the ticker: jump to the next favourite. */
function nextFavourite(): void {
  const favs = loadFavourites();
  if (favs.length === 0) {
    flash("No favourites yet");
    return;
  }
  const current = favs.findIndex((f) => sameLocation(f, here));
  stopTicker();
  setLocation(favs[(current + 1) % favs.length]);
  startTicker();
}

// ---- Menu ----

function openMenu(): void {
  stopTicker();
  menu = [{ title: "Menu", items: topItems(), index: 0, rebuild: topItems }];
  redraw();
}

function closeMenu(): void {
  menu = [];
  startTicker();
}

function push(screen: MenuScreen): void {
  menu.push(screen);
  redraw();
}

/** Rebuilds the innermost screen, dropping it when nothing is left in it. */
function refreshTop(): void {
  const screen = topScreen();
  if (!screen?.rebuild) return;
  screen.items = screen.rebuild();
  if (screen.items.length === 0) {
    menu.pop();
    refreshTop();
    return;
  }
  screen.index = Math.min(screen.index, screen.items.length - 1);
}

function back(): void {
  menu.pop();
  if (menu.length === 0) {
    closeMenu();
    return;
  }
  refreshTop();
  redraw();
}

function topItems(): MenuItem[] {
  const items: MenuItem[] = [
    { label: `Line: ${lineName(here.line)}`, select: openLines },
    { label: `Station: ${station?.name ?? "none"}`, select: () => openStations(here.line) },
    {
      label: `Direction: ${directionLabel(here.direction)}`,
      select: () => (station ? openDirections(here.line, station) : openStations(here.line)),
    },
  ];
  const favs = loadFavourites();
  if (favs.length > 0) items.push({ label: `Favourites (${favs.length})`, select: openFavourites });
  items.push({ label: "Save as favourite", select: saveFavourite });
  return items;
}

function favouriteItems(): MenuItem[] {
  return loadFavourites().map((f, i) => ({
    label: favouriteLabel(f),
    select: () => {
      setLocation(f);
      closeMenu();
    },
    long: () => deleteFavourite(i),
  }));
}

function openFavourites(): void {
  push({ title: "Favourites, hold OK: delete", items: favouriteItems(), index: 0, rebuild: favouriteItems });
}

function deleteFavourite(index: number): void {
  const favs = loadFavourites();
  favs.splice(index, 1);
  saveFavourites(favs);
  refreshTop();
  flash("Deleted");
}

function openLines(): void {
  push({
    title: "Line",
    items: LINES.map((l) => ({ label: l.name, select: () => openStations(l.id) })),
    index: Math.max(0, LINES.findIndex((l) => l.id === here.line)),
  });
}

function openStations(lineId: string): void {
  const stations = stationsOf(lineId);
  const current = lineId === here.line ? here.station : null;
  const screen: MenuScreen = {
    title: lineName(lineId),
    items: stations.map((s) => ({ label: s.name, select: () => openDirections(lineId, s) })),
    index: Math.max(0, stations.findIndex((s) => s.id === current)),
    start: () => {
      screen.index = nextLetterIndex(stations, screen.index);
      redraw();
    },
  };
  push(screen);
}

function openDirections(lineId: string, target: Station): void {
  const sameStation = lineId === here.line && target.id === here.station;
  const screen: MenuScreen = { title: target.name, items: [], index: 0 };
  let options: string[] = [];

  const fill = (live: string[]) => {
    const selected = options.length > 0 ? options[screen.index] : sameStation ? here.direction : ALL;
    options = directionOptions(lineId, target, live);
    if (!options.includes(selected)) options.push(selected);
    screen.items = options.map((d) => ({
      label: directionLabel(d),
      select: () => {
        setLocation({ line: lineId, station: target.id, direction: d });
        closeMenu();
      },
    }));
    screen.index = Math.max(0, options.indexOf(selected));
  };

  fill([]);
  push(screen);

  // Directions seen live are added in the background; the shipped list is usable straight away.
  if (prefs.testMode) return;
  getLiveDirections(lineId, target.id).then(
    (live) => {
      if (stopped || topScreen() !== screen) return;
      const before = options.join();
      fill(live);
      if (options.join() !== before) redraw();
    },
    (err) => report(err),
  );
}

// ---- Input and lifecycle ----

function quit(): void {
  stopped = true;
  stopTicker();
  clearTimeout(flashTimer);
  void clearAll();
  // Not detached from inside the handler itself: with nothing else left the unbind stops the app while the handler is still running.
  setTimeout(() => unbind?.(), 0);
}

function onInput(event: BusyInputEvent): void {
  if (stopped) return;
  if (!ready) {
    if (event.key === "back" && event.action === "short") quit();
    return;
  }

  const screen = topScreen();
  if (!screen) {
    if (event.key === "encoder") stepPage(event.delta);
    else if (event.key === "ok" && event.action === "short") openMenu();
    else if (event.key === "ok" && event.action === "long") saveFavourite();
    else if (event.key === "start" && event.action === "short") nextFavourite();
    else if (event.key === "back" && event.action === "short") quit();
    return;
  }

  if (event.key === "encoder") {
    const count = screen.items.length;
    if (count === 0) return;
    screen.index = (screen.index + event.delta + count) % count;
    redraw();
  } else if (event.key === "ok" && event.action === "short") {
    screen.items[screen.index]?.select?.();
  } else if (event.key === "ok" && event.action === "long") {
    screen.items[screen.index]?.long?.();
  } else if (event.key === "start" && event.action === "short") {
    screen.start?.();
  } else if (event.key === "back" && event.action === "short") {
    back();
  }
}

function start(loaded: Prefs): void {
  if (stopped) return;
  prefs = loaded;
  station = stationById(here.line, here.station);
  ready = true;
  startTicker();
}

/**
 * Entry point, called at the end of the file: the device runs this script from top to bottom and starts nothing by itself.
 */
function main(): void {
  unbind = listen("input", onInput);
  show(statusFrame("London Tube", "Loading...", DEFAULT_PREFS.color));
  loadPrefs().then(start, (err) => {
    report(err);
    start(DEFAULT_PREFS);
  });
}

main();
