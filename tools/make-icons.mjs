// Writes the app icons, src/appmeta/icon_front_8x8.png and icon_back_11x11.png: an Underground-style roundel.
// Run with `node tools/make-icons.mjs` after editing the pixel maps below.

import { writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { deflateSync } from 'node:zlib'

// Front: three tones per colour, light from the top right. "." is transparent.
const FRONT_PALETTE = {
  h: [0xff, 0x7a, 0x6e], // red highlight
  r: [0xdc, 0x24, 0x1f], // red
  s: [0x8e, 0x17, 0x12], // red shadow
  H: [0x8c, 0xaa, 0xff], // blue highlight
  B: [0x2a, 0x5c, 0xe6], // blue
  S: [0x14, 0x34, 0x99], // blue shadow
}
const FRONT = [
  '..rrhh..',
  '.rr..hh.',
  'sr....rh',
  'BBBBBBHH',
  'SSBBBBBB',
  'ss....rr',
  '.ss..rr.',
  '..ssrr..',
]

// Back: one colour, #888888, the same ring with 2 px diagonal steps and the bar across it.
const BACK_PALETTE = { '#': [0x88, 0x88, 0x88] }
const BACK = [
  '...#####...',
  '..##...##..',
  '.##.....##.',
  '##.......##',
  '###########',
  '###########',
  '###########',
  '##.......##',
  '.##.....##.',
  '..##...##..',
  '...#####...',
]

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

function crc32(buf) {
  let c = 0xffffffff
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}

/** 8-bit RGBA PNG; every pixel fully opaque or fully transparent. */
function png(rows, palette) {
  const height = rows.length
  const width = rows[0].length
  const raw = Buffer.alloc(height * (1 + width * 4))
  rows.forEach((row, y) => {
    if (row.length !== width) throw new Error(`row ${y} is ${row.length} wide, expected ${width}`)
    const base = y * (1 + width * 4)
    raw[base] = 0
    ;[...row].forEach((ch, x) => {
      if (ch === '.') return
      const rgb = palette[ch]
      if (!rgb) throw new Error(`unknown pixel "${ch}"`)
      raw.set([...rgb, 0xff], base + 1 + x * 4)
    })
  })
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

const appmeta = resolve(dirname(fileURLToPath(import.meta.url)), '../src/appmeta')
writeFileSync(resolve(appmeta, 'icon_front_8x8.png'), png(FRONT, FRONT_PALETTE))
writeFileSync(resolve(appmeta, 'icon_back_11x11.png'), png(BACK, BACK_PALETTE))
console.log(`Wrote icons to ${appmeta}`)
