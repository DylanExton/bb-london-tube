// Scenario tests: run the built app in tools/simulate.mjs and check what it draws.
// Build first with `pnpm test:sim`, which builds into .sim/ and then runs these.

import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const main = resolve(root, '.sim/io.github.dylanexton.london_tube/scripts/main.js')
const simulate = resolve(root, 'tools/simulate.mjs')

const EARLS_COURT = '/Line/district/Arrivals/940GZZLUECT'
const BATTERSEA = '/Line/northern/Arrivals/940GZZBPSUST'
const BATTERSEA_LOCATION = { line: 'northern', station: '940GZZBPSUST', direction: 'northbound' }

function run(scenario) {
  assert.ok(existsSync(main), 'build the app first: pnpm test:sim')
  const out = execFileSync(process.execPath, [simulate, main, '--scenario', JSON.stringify(scenario)], { encoding: 'utf8' })
  const line = out.split('\n').find((l) => l.startsWith('SIM_RESULT '))
  assert.ok(line, `no result from the simulator:\n${out}`)
  return JSON.parse(line.slice('SIM_RESULT '.length))
}

const shown = (result, text) => result.screens.some((s) => s.text.includes(text))
const last = (result) => result.screens.at(-1)
const quit = [500, 'back', 'short']

test('start-up shows the next trains at the default station and pages rotate', () => {
  const r = run({ tfl: { [EARLS_COURT]: 'earls-court-district' }, input: [[7000, 'ok', 'long'], [2500, 'back', 'short']], until: 500 })
  assert.ok(shown(r, "Earl's Court W"), 'station shown while loading')
  const first = r.screens.find((s) => s.elements.row0_dest && !s.elements.status_title)
  assert.deepEqual(first.elements, {
    row0_num: '1.',
    row0_dest: 'Wimbledon',
    row0_time: '3 m',
    row1_num: '2.',
    row1_dest: 'Wimbledon',
    row1_time: '12 m',
  })
  assert.ok(r.screens.some((s) => s.elements.row0_num === '2.'), 'second page shown after the page time')
  assert.ok(shown(r, 'Saved'), 'hold OK saves a favourite')
  assert.deepEqual(JSON.parse(r.storage.favourites), [{ line: 'district', station: '940GZZLUECT', direction: 'westbound' }])
  assert.equal(first.colors.row0_dest, '#F08000FF', 'platform-board amber by default')
  assert.deepEqual(r.errors, [])
})

test('Back quits: the listener is released and no timer is left', () => {
  const r = run({ tfl: { [EARLS_COURT]: 'earls-court-district' }, input: [[1500, 'back', 'short']], until: 1000 })
  assert.equal(r.unbound, true)
  assert.equal(r.pendingTimers, 0)
  assert.equal(Object.keys(last(r).elements).length, 0, 'screen cleared')
})

test('picker: line, then only that line\'s stations (Start jumps letters), then direction', () => {
  const r = run({
    tfl: { [EARLS_COURT]: 'earls-court-district', [BATTERSEA]: 'battersea-northern' },
    input: [
      [1500, 'ok', 'short'], // menu, on "Line: District"
      [300, 'ok', 'short'], // line list, on District
      [300, 'encoder', 1],
      [300, 'encoder', 1],
      [300, 'encoder', 1],
      [300, 'encoder', 1], // Northern
      [300, 'ok', 'short'], // Northern stations, from the top
      [300, 'start', 'short'], // first "B" station
      [300, 'encoder', 1],
      [300, 'encoder', 1], // Battersea Power Station
      [300, 'ok', 'short'], // directions
      [500, 'encoder', 1], // Northbound
      [300, 'ok', 'short'],
      [3000, 'back', 'short'],
    ],
    until: 500,
  })
  assert.ok(r.screens.some((s) => s.elements.menu_title === 'Line' && s.elements.menu_item === 'Northern'))
  const stationScreens = r.screens.filter((s) => s.elements.menu_title === 'Northern')
  assert.equal(stationScreens[0].elements.menu_item, 'Angel', 'stations start at the top for a new line')
  assert.equal(stationScreens[1].elements.menu_item, 'Balham', 'Start jumps to the next letter')
  assert.ok(stationScreens.every((s) => /^\d+\/52$/.test(s.elements.menu_pos)), 'only the 52 Northern line stations')
  assert.ok(r.screens.some((s) => s.elements.menu_title === 'Battersea Power Station' && s.elements.menu_item === 'Northbound'))
  assert.deepEqual(JSON.parse(r.storage.location), BATTERSEA_LOCATION)
  assert.ok(r.tflRequests.includes(BATTERSEA))
  assert.ok(r.screens.some((s) => s.elements.row0_dest === 'Northbound'), 'terminus departures shown by direction')
  assert.deepEqual(r.errors, [])
})

test('no trains: says so under the station name', () => {
  const r = run({ tfl: { '*': 'empty' }, input: [quit], until: 1000 })
  assert.ok(r.screens.some((s) => s.elements.status_title === "Earl's Court W" && s.elements.status_text === 'No trains'))
})

test('TfL errors: message shown, retries back off, the app keeps running', () => {
  const r = run({ tfl: { '*': 500 }, until: 60_000 })
  assert.ok(shown(r, "Can't reach TfL, retrying"))
  // Retries at 0, 5, 15, 35 s and then every 2 min at most: not a tight loop.
  assert.ok(r.tflRequests.length >= 3 && r.tflRequests.length <= 5, `${r.tflRequests.length} requests in 60 s`)
  assert.equal(r.unbound, false)
  assert.ok(r.pendingTimers >= 1, 'next retry scheduled')
})

test('Start cycles favourites; a saved location survives a restart', () => {
  const storage = { favourites: JSON.stringify([BATTERSEA_LOCATION]) }
  const r = run({
    storage,
    tfl: { [EARLS_COURT]: 'earls-court-district', [BATTERSEA]: 'battersea-northern' },
    input: [[1500, 'start', 'short'], [1500, 'ok', 'long'], [2500, 'back', 'short']],
    until: 500,
  })
  assert.ok(shown(r, 'Battersea Power Station N'))
  assert.ok(shown(r, 'Already saved'))
  assert.deepEqual(JSON.parse(r.storage.location), BATTERSEA_LOCATION)

  const again = run({ storage: r.storage, tfl: { [BATTERSEA]: 'battersea-northern' }, input: [quit], until: 500 })
  assert.deepEqual(again.tflRequests, [BATTERSEA])
})

test('a location stored by the old app falls back to the default station', () => {
  const storage = { location: JSON.stringify({ line: 'district', station: "Earl's Court", direction: 'westbound' }) }
  const r = run({ storage, tfl: { [EARLS_COURT]: 'earls-court-district' }, input: [quit], until: 500 })
  assert.deepEqual(r.tflRequests, [EARLS_COURT])
})

test('sample data setting: no TfL requests, colour and hold-first applied', () => {
  const r = run({ settings: { test_mode: true, hold_first: true, text_color: '#00FF00' }, input: [[7000, 'back', 'short']], until: 500 })
  assert.deepEqual(r.tflRequests, [])
  const board = r.screens.find((s) => s.elements.row0_dest === 'Upminster')
  assert.ok(board)
  assert.equal(board.colors.row0_dest, '#00FF00FF')
  assert.ok(r.screens.some((s) => s.elements.row0_num === '1.' && s.elements.row1_num === '3.'), 'first train held on top')
})
