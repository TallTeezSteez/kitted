// Renders the Kitted icon (blaze check on a forest tile) to PNGs with no dependencies.
// Run: node scripts/make-icons.mjs
import { writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'

const BG = [0x1f, 0x2a, 0x1b]
const FG = [0xf0, 0x70, 0x3f]
// check polyline in a 64-unit box, stroke width 6 (matches src/ui/Logo.tsx)
const PTS = [[20, 33.5], [28.5, 42], [45, 24]]
const HALF = 3

function segDist(px, py, [ax, ay], [bx, by]) {
  const dx = bx - ax, dy = by - ay
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)))
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
}

/** @param {number} size @param {{ radius: number, inset: number }} o radius/inset in 64-unit space */
function render(size, { radius, inset }) {
  const SS = 4
  const px = Buffer.alloc(size * size * 4)
  const scale = 64 / size
  // shrink the glyph toward the centre by `inset` (for maskable safe zone)
  const k = (64 - 2 * inset) / 64
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let bgCov = 0, fgCov = 0
      for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
        const u = (x + (sx + 0.5) / SS) * scale
        const v = (y + (sy + 0.5) / SS) * scale
        // rounded-rect coverage
        const cx = Math.min(Math.max(u, radius), 64 - radius)
        const cy = Math.min(Math.max(v, radius), 64 - radius)
        const inTile = radius === 0 || Math.hypot(u - cx, v - cy) <= radius
        if (!inTile) continue
        bgCov++
        const gu = (u - 32) / k + 32, gv = (v - 32) / k + 32
        const d = Math.min(segDist(gu, gv, PTS[0], PTS[1]), segDist(gu, gv, PTS[1], PTS[2]))
        if (d <= HALF) fgCov++
      }
      const n = SS * SS
      const a = bgCov / n, f = bgCov ? fgCov / bgCov : 0
      const i = (y * size + x) * 4
      for (let c = 0; c < 3; c++) px[i + c] = Math.round(BG[c] * (1 - f) + FG[c] * f)
      px[i + 3] = Math.round(a * 255)
    }
  }
  return png(size, px)
}

const CRC = new Int32Array(256).map((_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c
})
const crc32 = (buf) => {
  let c = -1
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ -1) >>> 0
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type), data])
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td))
  return Buffer.concat([len, td, crc])
}
function png(size, rgba) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0
  const raw = Buffer.alloc((size * 4 + 1) * size)
  for (let y = 0; y < size; y++) rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4)
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ])
}

const out = (f, b) => { writeFileSync(new URL(`../public/${f}`, import.meta.url), b); console.log('wrote', f) }
out('icon-192.png', render(192, { radius: 14, inset: 0 }))
out('icon-512.png', render(512, { radius: 14, inset: 0 }))
out('icon-maskable-512.png', render(512, { radius: 0, inset: 9 }))
out('apple-touch-icon.png', render(180, { radius: 0, inset: 4 }))
out('favicon-32.png', render(32, { radius: 14, inset: 0 }))
// the Windows desktop app's icon (same tile as icon-512)
const outDesktop = (f, b) => { writeFileSync(new URL(`../desktop/${f}`, import.meta.url), b); console.log('wrote desktop/' + f) }
outDesktop('icon.png', render(512, { radius: 14, inset: 0 }))
