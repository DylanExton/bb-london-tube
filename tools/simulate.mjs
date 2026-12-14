// Runs a built copy of the app in Node against a mocked BUSY Bar and mocked TfL responses, feeding it scripted input
// and recording every screen. Catches logic bugs without a device; it does not emulate the device's memory limits,
// fonts or rendering. Adapted from BusyBar-Apps/js-app-guide/tools/simulate.mjs.
//
//   pnpm build --bundle --no-minify --emit dir --out .sim
//   node tools/simulate.mjs .sim/io.github.dylanexton.london_tube/scripts/main.js --scenario '<json>'
//
// The scenario is JSON (or a path to a JSON file):
//   settings  values returned by GET /api/apps/settings
//   storage   localStorage contents (values are strings)
//   tfl       TfL path → fixture name in test/fixtures, or an HTTP status number; "*" matches any other path
//   input     list of [delayMs, key, action]; for the encoder, action is the delta (1 or -1)
//   until     app time in ms to keep running after the last input, default 2000
//   speed     how much faster than real time the app's timers run, default 50
//
// Each screen change is printed as "[app time] screen: id="text" ...". The last line is "SIM_RESULT {json}" with
// every screen, the final localStorage, the TfL requests made, errors logged, whether the app released its input
// listener and how many of its timers were still pending afterwards.

import { readFileSync, existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const [mainPath, flag, scenarioArg] = process.argv.slice(2)
if (!mainPath || flag !== '--scenario' || !scenarioArg) {
  console.error("usage: node tools/simulate.mjs <path/to/scripts/main.js> --scenario '<json or file>'")
  process.exit(2)
}
const scenario = JSON.parse(existsSync(scenarioArg) ? readFileSync(scenarioArg, 'utf8') : scenarioArg)
const speed = scenario.speed ?? 50

// ---- Time: the app's timers run `speed` times faster, and Date.now() agrees with them ----

const real = { setTimeout, clearTimeout, setInterval, clearInterval, now: Date.now }
const t0 = real.now()
const appNow = () => t0 + (real.now() - t0) * speed
Date.now = appNow
const stamp = () => `[${((appNow() - t0) / 1000).toFixed(1)}s]`

const liveTimers = new Set()
globalThis.setTimeout = (fn, ms = 0, ...args) => {
  const handle = real.setTimeout(() => {
    liveTimers.delete(handle)
    fn(...args)
  }, ms / speed)
  liveTimers.add(handle)
  return handle
}
globalThis.clearTimeout = (handle) => {
  liveTimers.delete(handle)
  real.clearTimeout(handle)
}
globalThis.setInterval = (fn, ms = 0, ...args) => {
  const handle = real.setInterval(fn, ms / speed, ...args)
  liveTimers.add(handle)
  return handle
}
globalThis.clearInterval = (handle) => {
  liveTimers.delete(handle)
  real.clearInterval(handle)
}
const sleep = (appMs) => new Promise((r) => real.setTimeout(r, appMs / speed))

// ---- Mocked bar and TfL ----

const screen = new Map()
const screens = []
const tflRequests = []
const errors = []
let lastPrinted = ''

function snapshot() {
  const els = [...screen.values()].sort((a, b) => (a.y ?? 0) - (b.y ?? 0) || (a.x ?? 0) - (b.x ?? 0))
  const out = els.map((e) => `${e.id}=${JSON.stringify(e.text ?? `<${e.type}>`)}`).join('  ')
  if (out === lastPrinted) return
  lastPrinted = out
  console.log(`${stamp()} screen: ${out || '(empty)'}`)
  screens.push({
    t: appNow() - t0,
    text: els.map((e) => e.text ?? '').filter(Boolean),
    elements: Object.fromEntries(els.map((e) => [e.id, e.text])),
    colors: Object.fromEntries(els.map((e) => [e.id, e.color])),
  })
}

const jsonResponse = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

function tfl(url) {
  tflRequests.push(url.pathname)
  const routes = scenario.tfl ?? {}
  const target = routes[url.pathname] ?? routes['*'] ?? 404
  if (typeof target === 'number') return jsonResponse({ message: 'mocked error' }, target)
  return new Response(readFileSync(resolve(root, 'test/fixtures', `${target}.json`), 'utf8'), { status: 200 })
}

async function bar(url, request) {
  const route = `${request.method} ${url.pathname}`
  if (route === 'GET /api/version') return jsonResponse({ api_semver: '27.16.0' })
  if (route === 'GET /api/apps/settings') return jsonResponse({ version: 1, values: scenario.settings ?? {} })
  if (route === 'POST /api/display/draw') {
    const draw = JSON.parse(await request.text())
    for (const e of draw.elements) screen.set(e.id, e)
    snapshot()
    return jsonResponse({ result: 'OK' })
  }
  if (route === 'DELETE /api/display/draw') {
    // busy-lib 0.21 sends { application_name, element_ids? } as a JSON body.
    const text = await request.text()
    const ids = text ? JSON.parse(text).element_ids : undefined
    if (ids) for (const id of ids) screen.delete(id)
    else screen.clear()
    snapshot()
    return jsonResponse({ result: 'OK' })
  }
  console.log(`${stamp()} unmocked bar request: ${route}`)
  return jsonResponse({ error: 'not mocked' }, 404)
}

globalThis.fetch = async (input, init) => {
  const request = input instanceof Request ? input : new Request(input, init)
  const url = new URL(request.url)
  return url.hostname === 'api.tfl.gov.uk' ? tfl(url) : bar(url, request)
}

const store = new Map(Object.entries(scenario.storage ?? {}))
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => {
    store.set(k, String(v))
    console.log(`${stamp()} localStorage.${k} = ${v}`)
  },
  removeItem: (k) => store.delete(k),
}

const realError = console.error
console.error = (...args) => {
  errors.push(args.join(' '))
  realError(`${stamp()} console.error:`, ...args)
}

let handler = null
let unbound = false
globalThis.listen = (type, h) => {
  if (type !== 'input') throw new TypeError(`unknown event type ${type}`)
  if (handler) throw new TypeError('an input handler is already attached')
  handler = h
  return () => {
    handler = null
    unbound = true
    console.log(`${stamp()} input unbound`)
  }
}

// ---- Run ----

function finish() {
  const result = {
    screens,
    storage: Object.fromEntries(store),
    tflRequests,
    errors,
    unbound,
    pendingTimers: liveTimers.size,
  }
  console.log(`SIM_RESULT ${JSON.stringify(result)}`)
  process.exit(0)
}

await import(pathToFileURL(resolve(mainPath)).href)

for (const [delay, key, action] of scenario.input ?? []) {
  await sleep(delay)
  console.log(`${stamp()} >> ${key} ${action}`)
  if (!handler) continue
  if (key === 'encoder') handler({ key, action: action > 0 ? 'clockwise' : 'counterclockwise', delta: action > 0 ? 1 : -1 })
  else handler({ key, action })
}
await sleep(scenario.until ?? 2000)
finish()
