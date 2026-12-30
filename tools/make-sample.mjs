// 架空のサンプル時刻表を作る。実在のダイヤではない。 実行: node tools/make-sample.mjs
import { readFileSync, writeFileSync } from 'node:fs'

const root = new URL('../public/data/', import.meta.url)
const { stations } = JSON.parse(readFileSync(new URL('line.json', root), 'utf8'))
const FAST = ['米原', '彦根', '能登川', '近江八幡', '野洲', '守山', '草津', '南草津', '石山', '大津', '山科', '京都', '高槻', '新大阪', '大阪']
const LIMITED = ['米原', '草津', '京都', '新大阪', '大阪']

// first: 路線データ内で最初に停まる駅 / minute: 毎時何分発 / every: 何時間おき
const patterns = [
  { type: '新快速', origin: '野洲', first: '野洲', last: '大阪', dest: '姫路', minute: 0, every: 1 },
  { type: '新快速', origin: '米原', first: '米原', last: '大阪', dest: '姫路', minute: 10, every: 2 },
  { type: '新快速', origin: '敦賀', first: '米原', last: '大阪', dest: '姫路', minute: 40, every: 3 },
  { type: '特急', origin: '米原', first: '米原', last: '大阪', dest: '大阪', minute: 25, every: 4 },
  { type: '普通', origin: '篠原', first: '篠原', last: '大阪', dest: '大阪', minute: 20, every: 2 },
  { type: '普通', origin: '守山', first: '守山', last: '大阪', dest: '大阪', minute: 35, every: 2 },
  { type: '普通', origin: '野洲', first: '野洲', last: '京都', dest: '京都', minute: 50, every: 2 },
  { type: '新快速', origin: '大阪', first: '大阪', last: '野洲', dest: '野洲', minute: 5, every: 1 },
  { type: '新快速', origin: '姫路', first: '大阪', last: '米原', dest: '米原', minute: 30, every: 2 },
  { type: '普通', origin: '高槻', first: '高槻', last: '米原', dest: '米原', minute: 15, every: 3 },
]
const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

const trains = []
for (const serviceDays of ['weekday', 'holiday']) {
  for (const p of patterns) {
    const calls = p.type === '新快速' ? FAST : p.type === '特急' ? LIMITED : stations
    const a = stations.indexOf(p.first)
    const b = stations.indexOf(p.last)
    const path = a < b ? stations.slice(a, b + 1) : stations.slice(b, a + 1).reverse()
    const perStation = p.type === '普通' ? 3 : 2
    for (let h = 5; h <= 24; h += p.every) {
      const start = h * 60 + p.minute + (serviceDays === 'holiday' ? 4 : 0)
      const stops = path
        .map((station, i) => ({ station, t: start + i * perStation }))
        .filter((s) => calls.includes(s.station) || s.station === p.first || s.station === p.last)
      if (stops.at(-1).t >= 27 * 60) continue
      trains.push({
        id: `sample-${String(trains.length + 1).padStart(3, '0')}`,
        serviceDays,
        type: p.type,
        destination: p.dest,
        origin: p.origin,
        stops: stops.map((s, i) => ({
          station: s.station,
          ...(i > 0 && { arr: hhmm(s.t) }),
          ...(i < stops.length - 1 && { dep: hhmm(s.t) }),
        })),
      })
    }
  }
}
const body = trains.map((t) => '    ' + JSON.stringify(t)).join(',\n')
writeFileSync(
  new URL('trains.json', root),
  `{\n  "timetableVersion": "SAMPLE",\n  "isSample": true,\n  "trains": [\n${body}\n  ]\n}\n`,
)
console.log(`${trains.length} trains`)
