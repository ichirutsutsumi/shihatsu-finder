import { parseTime } from './time'
import type { Line, ServiceDay, Train } from './types'

/** 進行方向。駅順どおりなら 1、逆なら -1、決められなければ null */
export function direction(line: Line, from: string, to: string): 1 | -1 | null {
  const a = line.stations.indexOf(from)
  const b = line.stations.indexOf(to)
  if (a < 0 || b < 0 || a === b) return null
  return b > a ? 1 : -1
}

/** [乗る駅, 1駅前, 2駅前, …]。長さ - 1 がスライダーの最大値 */
export function originCandidates(line: Line, from: string, to: string): string[] {
  const dir = direction(line, from, to)
  if (dir === null) return []
  const i = line.stations.indexOf(from)
  return dir === 1 ? line.stations.slice(0, i + 1).reverse() : line.stations.slice(i)
}

export interface Query {
  from: string
  to: string
  day: ServiceDay
  n: number
  includeCloser: boolean
  /** この時刻（分）以降に発車する電車だけ。null は終日 */
  after: number | null
}

export interface Hit {
  train: Train
  dep: number
  arr: number
  /** 何駅前が始発か。路線データの範囲外なら null */
  distance: number | null
}

/** 乗る駅と降りる駅の両方にこの順で停まる電車を、発車順に返す */
export function ridable(line: Line, trains: Train[], q: Omit<Query, 'n' | 'includeCloser'>): Hit[] {
  const candidates = originCandidates(line, q.from, q.to)
  if (candidates.length === 0) return []
  const hits: Hit[] = []
  for (const train of trains) {
    if (train.serviceDays !== q.day) continue
    const i = train.stops.findIndex((s) => s.station === q.from)
    const j = train.stops.findIndex((s) => s.station === q.to)
    if (i < 0 || j <= i) continue
    const dep = parseTime(train.stops[i].dep ?? '')
    const arr = parseTime(train.stops[j].arr ?? train.stops[j].dep ?? '')
    if (dep === null || arr === null) continue
    if (q.after !== null && dep < q.after) continue
    const d = candidates.indexOf(train.origin)
    hits.push({ train, dep, arr, distance: d < 0 ? null : d })
  }
  return hits.sort((a, b) => a.dep - b.dep || a.arr - b.arr)
}

export interface SearchResult {
  hits: Hit[]
  /** 該当0件のときだけ入る、始発駅が一番近い電車 */
  nearest: Hit | null
}

export function search(line: Line, trains: Train[], q: Query): SearchResult {
  const all = ridable(line, trains, q)
  const hits = all.filter(
    (h) => h.distance !== null && (q.includeCloser ? h.distance <= q.n : h.distance === q.n),
  )
  let nearest: Hit | null = null
  if (hits.length === 0) {
    for (const h of all) {
      if (h.distance === null) continue
      if (nearest === null || h.distance < nearest.distance!) nearest = h
    }
  }
  return { hits, nearest }
}
