// アプリのアイコン（路線の線と、始発駅の丸）を PNG で作る。 実行: node tools/make-icons.mjs
import { writeFileSync } from 'node:fs'
import { crc32, deflateSync } from 'node:zlib'

const BG = [18, 50, 74], RAIL = [122, 160, 184], ON = [255, 194, 51]
function color(x, y) {
  const disc = (cx, r) => Math.hypot(x - cx, y - 0.5) < r
  if (disc(0.3, 0.085)) return BG
  if (disc(0.3, 0.16)) return ON
  if (disc(0.72, 0.075)) return RAIL
  if (Math.abs(y - 0.5) < 0.025 && x > 0.3 && x < 0.88) return RAIL
  return BG
}
function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data])
  const out = Buffer.alloc(body.length + 8)
  out.writeUInt32BE(data.length, 0)
  body.copy(out, 4)
  out.writeUInt32BE(crc32(body), body.length + 4)
  return out
}
function png(size) {
  const S = 3, rows = []
  for (let y = 0; y < size; y++) {
    const row = Buffer.alloc(1 + size * 3)
    for (let x = 0; x < size; x++) {
      const sum = [0, 0, 0]
      for (let i = 0; i < S * S; i++) {
        const c = color((x + ((i % S) + 0.5) / S) / size, (y + (Math.floor(i / S) + 0.5) / S) / size)
        for (let k = 0; k < 3; k++) sum[k] += c[k]
      }
      for (let k = 0; k < 3; k++) row[1 + x * 3 + k] = Math.round(sum[k] / (S * S))
    }
    rows.push(row)
  }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(size, 0); head.writeUInt32BE(size, 4); head[8] = 8; head[9] = 2
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(Buffer.concat(rows))), chunk('IEND', Buffer.alloc(0))])
}
for (const [name, size] of [['pwa-192x192', 192], ['pwa-512x512', 512], ['apple-touch-icon', 180]])
  writeFileSync(new URL(`../public/${name}.png`, import.meta.url), png(size))
